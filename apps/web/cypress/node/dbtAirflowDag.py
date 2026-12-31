"""Exercise Raven's admitted dbt plan with a real, retrying Airflow task."""

import json
import os
import re
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from http.client import HTTPConnection
from pathlib import Path
from urllib.parse import urlencode

from airflow.sdk import DAG, get_current_context, task
from airflow.sdk.exceptions import AirflowFailException


REQUEST = Path("/tmp/request.json")
DENIED = Path("/tmp/denied")
STAGE = Path("/tmp/stage")
EVIDENCE = Path("/tmp/evidence.json")


def require(ok, message):
    if not ok:
        raise AirflowFailException(message)


def send(route, headers, body=None, *, discard=False):
    """Fixed disposable API, no redirects and no response bodies in logs."""
    client = HTTPConnection("host.docker.internal", 3300, timeout=15)
    try:
        client.request("GET" if body is None else "POST", route, body, headers)
        response = client.getresponse()
        if discard or response.status >= 400:
            return response.status, None
        return response.status, json.loads(response.read())
    finally:
        client.close()


def token_header(request):
    return {"Authorization": "Bearer " + request["token"]}


def require_denied(headers, body):
    STAGE.write_text("denial", encoding="utf-8")
    status, _ = send("/runs/start", headers, body, discard=True)
    require(status == 401, "Unprotected submission")
    DENIED.write_text(str(status), encoding="utf-8")


@task(retries=1, retry_delay=timedelta(seconds=1), multiple_outputs=False)
def submit():
    request = json.loads(REQUEST.read_bytes())
    attempt = get_current_context()["ti"].try_number
    headers = {"Content-Type": "application/json", "Idempotency-Key": request["key"]}
    payload = json.dumps(request["command"]).encode()
    if attempt == 1:
        require_denied(headers, payload)
    STAGE.write_text("start" if attempt == 1 else "retry", encoding="utf-8")
    status, receipt = send(
        "/runs/start", headers | token_header(request), payload, discard=attempt == 1
    )
    require(status == 202, "Run was not accepted")
    if attempt == 1:
        raise ConnectionError("Discarded first accepted receipt")
    require(receipt.get("accepted") is True, "Missing acceptance")
    require(receipt.get("duplicate") is True, "Retry did not recover a Run")
    run_id = receipt["runId"]
    require(re.fullmatch(r"run_[a-f0-9-]{36}", run_id), "Unexpected Run ID")
    return {
        "attempts": attempt,
        "runId": run_id,
        "denied": int(DENIED.read_text(encoding="utf-8")),
        "duplicate": receipt["duplicate"],
    }


def terminal_run(request, run_id):
    command = request["command"]
    query = urlencode({k: command[k] for k in ("tenantId", "projectId", "environmentId")})
    route = f"/runs/{run_id}?{query}"
    deadline = time.monotonic() + 100
    while time.monotonic() < deadline:
        status, run = send(route, token_header(request))
        require(status == 200 and run["runId"] == run_id, "Run not visible")
        if run["status"] in ("COMPLETED", "FAILED"):
            return run
        time.sleep(1)
    raise AirflowFailException("Unfinished dbt Run")


@task(retries=0)
def observe(receipt):
    request = json.loads(REQUEST.read_bytes())
    STAGE.write_text("observe", encoding="utf-8")
    run = terminal_run(request, receipt["runId"])
    STAGE.write_text("selection", encoding="utf-8")
    selected = request["command"]["selection"]["nodeIds"]
    require(run["modelSelection"]["modelIds"] == selected, "Unexpected selection")
    STAGE.write_text("provenance", encoding="utf-8")
    provenance = run["provenance"]
    result = {
        **receipt,
        "status": run["status"],
        "planDigest": provenance["persistedPlan"]["canonicalPlanSha256"],
        "fileDigest": provenance["authoring"]["dbtProjectContentSetSha256"],
    }
    STAGE.write_text("receipt", encoding="utf-8")
    EVIDENCE.write_text(json.dumps(result), encoding="utf-8")
    require(run["status"] == "COMPLETED", "dbt Run failed")


with DAG(
    "raven_dbt_recovery",
    start_date=datetime(2026, 1, 1, tzinfo=timezone.utc),
    catchup=False,
    schedule=None,
) as dag:
    observe(submit())


def main():
    os.umask(0o077)
    REQUEST.write_bytes(sys.stdin.buffer.read())
    print("RAVEN_STAGE setup")
    subprocess.run(["airflow", "db", "migrate"], check=True)
    outcome = dag.test(logical_date=datetime.now(timezone.utc))
    if STAGE.exists():
        print("RAVEN_STAGE " + STAGE.read_text(encoding="utf-8"))
    result = json.loads(EVIDENCE.read_bytes())
    print("RAVEN_STAGE finished")
    result.update(dagRunId=outcome.run_id, dagState=outcome.state)
    print("RAVEN_AIRFLOW_EVIDENCE " + json.dumps(result))


if __name__ == "__main__":
    main()
