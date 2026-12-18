{{ config(
    materialized='table',
    meta={'dvt': {'run_parameters': [
        {'name': 'include_refunds', 'type': 'boolean', 'defaultValue': true}
    ]}}
) }}

{% set states = ['paid', 'refunded'] if var('include_refunds', true) else ['paid'] %}

select
    c.customer_id,
    c.customer_name,
    {% for state in states %}
    sum(case when o.status = '{{ state }}' then o.net_amount else 0 end) as {{ state }}_amount,
    {% endfor %}
    coalesce(sum(o.net_amount), 0) as total
from [[customers]] as c
left join [[orders]] as o on o.customer_id = c.customer_id
    and o.status in ({% for state in states %}'{{ state }}'{% if not loop.last %}, {% endif %}{% endfor %})
group by c.customer_id, c.customer_name
