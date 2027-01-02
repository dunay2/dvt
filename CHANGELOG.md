# Changelog

## 0.26.0 (2027-01-02)

## What's Changed
* fix(web): Promote the verified Raven workbench changes by @dunay2 in https://github.com/dunay2/dvt/pull/4416
* feat(release): Promote Raven Flow and dbt publication to main in the first stage by @dunay2 in https://github.com/dunay2/dvt/pull/4607
* feat(release): Promote Raven Flow revisions, SQL presentation and explorer navigation by @dunay2 in https://github.com/dunay2/dvt/pull/4614
* feat(release): Promote the complete Raven Flow and dependent publication candidate by @dunay2 in https://github.com/dunay2/dvt/pull/4617
* fix(release): Recover the published Raven baseline and explicit projection returns by @dunay2 in https://github.com/dunay2/dvt/pull/4627
* fix(ci): Bound Chromium capture memory during native proof finalization by @dunay2 in https://github.com/dunay2/dvt/pull/4633
* fix(ci): Validate protected main independently of develop synchronization by @dunay2 in https://github.com/dunay2/dvt/pull/4635


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.25.0...v0.26.0

## 0.25.0 (2026-12-16)

### Raven highlights

* Review the selected Flow output before running it. Bind a source to one model instance, group each model with its sources and reopen the saved layout. See [#4356](https://github.com/dunay2/dvt/pull/4356), [#4365](https://github.com/dunay2/dvt/pull/4365), [#4375](https://github.com/dunay2/dvt/pull/4375) and [#4377](https://github.com/dunay2/dvt/pull/4377).
* Commit a single native model or a project checkpoint with its models and saved views. Compare Git revisions before recovering previous work. See [#4379](https://github.com/dunay2/dvt/pull/4379).
* Keep SQL drafts and documents open across editor changes, add Git messages and open the Entities workbench to manage versioned business keys. See [#4240](https://github.com/dunay2/dvt/pull/4240), [#4286](https://github.com/dunay2/dvt/pull/4286) and [#4339](https://github.com/dunay2/dvt/pull/4339).
* Build PostgreSQL models using native LAG, grouped bigint sums, cumulative ROWS windows, distinct counts and HAVING. See [#4194](https://github.com/dunay2/dvt/pull/4194), [#4195](https://github.com/dunay2/dvt/pull/4195), [#4254](https://github.com/dunay2/dvt/pull/4254), [#4257](https://github.com/dunay2/dvt/pull/4257) and [#4258](https://github.com/dunay2/dvt/pull/4258).
* Capture and reopen PostgreSQL data with DuckDB, recover the original run after a lost receipt and inspect a run without losing list context. See [#4291](https://github.com/dunay2/dvt/pull/4291), [#4253](https://github.com/dunay2/dvt/pull/4253) and [#4347](https://github.com/dunay2/dvt/pull/4347).
* Reuse logical dbt references, generate editable dbt files from templates and run selected seeds from the project manifest. See [#4310](https://github.com/dunay2/dvt/pull/4310), [#4315](https://github.com/dunay2/dvt/pull/4315) and [#4318](https://github.com/dunay2/dvt/pull/4318).

### Dependencies

* Update the Temporal SDK to 1.27.0, Sonner to 2.0.8, Vitest to 5.1.2 and Node declarations to 26.6.11. Refresh the lint toolchain and pin setup-node 7.2.0, CodeQL 4.39.7 and Release Please 5.0.3.

## What's Changed
* fix(web): Keep Explorer model selection in the foreground editor by @dunay2 in https://github.com/dunay2/dvt/pull/3990
* feat(web): Integrate the SQL worksheet and reconcile local workspace changes by @dunay2 in https://github.com/dunay2/dvt/pull/3998
* fix(web): Integrate Canvas authoring and inline Model inputs by @dunay2 in https://github.com/dunay2/dvt/pull/4015
* feat(web): Add protected Projects management by @dunay2 in https://github.com/dunay2/dvt/pull/4018
* fix(web): Preserve Canvas drafts and share authoring components by @dunay2 in https://github.com/dunay2/dvt/pull/4019
* fix(web): Integrate project management and preserve Canvas model editing by @dunay2 in https://github.com/dunay2/dvt/pull/4031
* fix(web): Keep prepared Model SQL inputs and report preview failures by @dunay2 in https://github.com/dunay2/dvt/pull/4033
* fix(api): Integrate Canvas SQL authoring and preview corrections by @dunay2 in https://github.com/dunay2/dvt/pull/4043
* fix(web): Restore JOIN configuration and output editing by @dunay2 in https://github.com/dunay2/dvt/pull/4044
* fix(adapters): Fuse adjacent SQL target projections in Substrait by @dunay2 in https://github.com/dunay2/dvt/pull/4048
* fix(web): Integrate pending Canvas improvements by @dunay2 in https://github.com/dunay2/dvt/pull/4059
* fix(web): Localize SQL presentation diagnostics by @dunay2 in https://github.com/dunay2/dvt/pull/4061
* fix(api): Execute the exact prepared Canvas Model SQL by @dunay2 in https://github.com/dunay2/dvt/pull/4063
* fix(web): Validate edited SQL with retained output fields by @dunay2 in https://github.com/dunay2/dvt/pull/4065
* feat(web): Manage project context and environments by @dunay2 in https://github.com/dunay2/dvt/pull/4070
* fix(web): Remove the persistent Model SQL hint by @dunay2 in https://github.com/dunay2/dvt/pull/4071
* style(web): Apply the sidebar destination icons by @dunay2 in https://github.com/dunay2/dvt/pull/4073
* ci(ci): Promote the develop readiness workflow by @dunay2 in https://github.com/dunay2/dvt/pull/4079
* chore(release): Promote develop to main by @dunay2 in https://github.com/dunay2/dvt/pull/4215


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.24.3...v0.25.0

## 0.24.3 (2026-11-21)

## What's Changed
* fix(web): Restore the Canvas side dock after a refused collapse by @dunay2 in https://github.com/dunay2/dvt/pull/3988


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.24.2...v0.24.3

## 0.24.2 (2026-11-21)

## What's Changed
* fix(ci): Select the Web render proof for changed template recipes by @dunay2 in https://github.com/dunay2/dvt/pull/3986


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.24.1...v0.24.2

## 0.24.1 (2026-11-21)

## What's Changed
* fix(web): Integrate JOIN output and required workbench changes by @dunay2 in https://github.com/dunay2/dvt/pull/3984


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.24.0...v0.24.1

## 0.24.0 (2026-11-19)

## What's Changed
* style(web): Compact Model Explorer rows with shared control sizing by @dunay2 in https://github.com/dunay2/dvt/pull/3965
* feat(web): Open the security menu in the Administration workspace by @dunay2 in https://github.com/dunay2/dvt/pull/3968
* fix(web): Open the selected or first model from the view shortcuts by @dunay2 in https://github.com/dunay2/dvt/pull/3970
* feat(web): Change the JOIN type from its semantic card icon by @dunay2 in https://github.com/dunay2/dvt/pull/3976
* feat(web): Author project SQL from reusable templates by @dunay2 in https://github.com/dunay2/dvt/pull/3978
* feat(api): Page scoped workspace directories for template discovery by @dunay2 in https://github.com/dunay2/dvt/pull/3980
* feat(web): Run Code models with typed conditional parameters by @dunay2 in https://github.com/dunay2/dvt/pull/3981
* test(web): Restore relational card browser evidence by @dunay2 in https://github.com/dunay2/dvt/pull/3982
* chore(deps): Integrate four updates and preserve accessible control names by @dunay2 in https://github.com/dunay2/dvt/pull/3983


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.23.0...v0.24.0

## 0.23.0 (2026-11-18)

## What's Changed
* feat(web): Open Model Output and generate SQL on demand by @dunay2 in https://github.com/dunay2/dvt/pull/3941
* feat(api): Apply governed simplification to inspected Model SQL by @dunay2 in https://github.com/dunay2/dvt/pull/3943
* fix(ci): Admit native rail declarations before implementation by @dunay2 in https://github.com/dunay2/dvt/pull/3946
* feat(web): Add a SQL authoring pane to the Model workbench by @dunay2 in https://github.com/dunay2/dvt/pull/3948
* feat(web): Keep project Models visible across semantic and SQL views by @dunay2 in https://github.com/dunay2/dvt/pull/3949
* feat(web): Compose independent working Models inside the semantic Canvas by @dunay2 in https://github.com/dunay2/dvt/pull/3952
* fix(ci): Close browser regressions and consolidate dependency maintenance by @dunay2 in https://github.com/dunay2/dvt/pull/3953
* fix(web): Open the selected Model from its view shortcuts by @dunay2 in https://github.com/dunay2/dvt/pull/3962
* style(web): Align Templates with shared application presentation by @dunay2 in https://github.com/dunay2/dvt/pull/3963


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.22.6...v0.23.0

## 0.22.6 (2026-11-15)

## What's Changed
* fix(web): Improve navigation glyph legibility by @dunay2 in https://github.com/dunay2/dvt/pull/3930
* fix(web): Keep rail selection exclusive and color shared icons by @dunay2 in https://github.com/dunay2/dvt/pull/3933


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.22.5...v0.22.6

## 0.22.5 (2026-11-15)

## What's Changed
* refactor(web): Extract Shell helpers with compatible provider proof runners by @dunay2 in https://github.com/dunay2/dvt/pull/3926


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.22.4...v0.22.5

## 0.22.4 (2026-11-15)

## What's Changed
* refactor(web): Reuse canonical language admission in Shell by @dunay2 in https://github.com/dunay2/dvt/pull/3922


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.22.3...v0.22.4

## 0.22.3 (2026-11-15)

## What's Changed
* fix(ci): Admit global Web styles through existing evidence routing by @dunay2 in https://github.com/dunay2/dvt/pull/3916


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.22.2...v0.22.3

## 0.22.2 (2026-11-14)

## What's Changed
* refactor(web): Separate global theme tokens from HTML base styles by @dunay2 in https://github.com/dunay2/dvt/pull/3914


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.22.1...v0.22.2

## 0.22.1 (2026-11-14)

## What's Changed
* refactor(web): Partition Shell behavior proofs by presentation responsibility by @dunay2 in https://github.com/dunay2/dvt/pull/3910


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.22.0...v0.22.1

## 0.22.0 (2026-11-14)

## What's Changed
* refactor(web): Consolidate project settings in the rail and file actions in Code by @dunay2 in https://github.com/dunay2/dvt/pull/3845
* refactor(web): Simplify connection health to a colored pilot by @dunay2 in https://github.com/dunay2/dvt/pull/3847
* refactor(web): Show workspace breadcrumb and consolidate project properties by @dunay2 in https://github.com/dunay2/dvt/pull/3848
* refactor(web): Separate Vitest routing and resolve LIVE prerequisites early by @dunay2 in https://github.com/dunay2/dvt/pull/3855
* test(web): Assert pending bootstrap through the accessible health pilot by @dunay2 in https://github.com/dunay2/dvt/pull/3856
* docs(docs): Record accepted component family cohesion decision by @dunay2 in https://github.com/dunay2/dvt/pull/3858
* ci(ci): Separate local readiness from hosted browser acceptance by @dunay2 in https://github.com/dunay2/dvt/pull/3859
* fix(ci): Preserve coverage failures during bounded fixture cleanup by @dunay2 in https://github.com/dunay2/dvt/pull/3861
* feat(web): Compact header and reveal Focus controls by @dunay2 in https://github.com/dunay2/dvt/pull/3849
* fix(api): Reject preview selection from a different connection by @dunay2 in https://github.com/dunay2/dvt/pull/3865
* ci(ci): Preserve changed browser scenarios in local readiness by @dunay2 in https://github.com/dunay2/dvt/pull/3868
* perf(ci): Scope API lint and deduplicate dependency preparation by @dunay2 in https://github.com/dunay2/dvt/pull/3870
* ci(ci): Give hosted CI tool contracts one producer by @dunay2 in https://github.com/dunay2/dvt/pull/3873
* feat(api): Bind native dbt compilation to target context by @dunay2 in https://github.com/dunay2/dvt/pull/3875
* feat(api): Require native compilation before file Preview admission by @dunay2 in https://github.com/dunay2/dvt/pull/3878
* ci(ci): Prepare Planning DB only for selected workflow consumers by @dunay2 in https://github.com/dunay2/dvt/pull/3880
* feat(web): Compile and materialize the current Code model by @dunay2 in https://github.com/dunay2/dvt/pull/3883
* perf(ci): Retain local proof for additive browser catalogs by @dunay2 in https://github.com/dunay2/dvt/pull/3885
* feat(web): Add scoped file creation actions to Code Explorer by @dunay2 in https://github.com/dunay2/dvt/pull/3886
* refactor(ci): Split Chromium diagnostic contracts into focused families by @dunay2 in https://github.com/dunay2/dvt/pull/3888
* refactor(web): Separate AppShell presenters and styles by responsibility by @dunay2 in https://github.com/dunay2/dvt/pull/3890
* ci(ci): Observe CI tool test costs without another execution by @dunay2 in https://github.com/dunay2/dvt/pull/3892
* perf(ci): Reuse isolated architecture analysis without repeated CLI startup by @dunay2 in https://github.com/dunay2/dvt/pull/3894
* refactor(web): Isolate Canvas workspace navigation styles by @dunay2 in https://github.com/dunay2/dvt/pull/3896
* perf(ci): Distribute focused Canvas suites across hosted groups by @dunay2 in https://github.com/dunay2/dvt/pull/3898
* refactor(web): Centralize scoped Shell context menu arbitration by @dunay2 in https://github.com/dunay2/dvt/pull/3901
* fix(ci): Preserve owned Web and retained Code browser evidence by @dunay2 in https://github.com/dunay2/dvt/pull/3906


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.21.0...v0.22.0

## 0.21.0 (2026-11-11)

## What's Changed
* fix(web): Compact code inspection and inspector header actions by @dunay2 in https://github.com/dunay2/dvt/pull/3740
* fix(web): Keep Canvas cards stationary when inspecting properties by @dunay2 in https://github.com/dunay2/dvt/pull/3745
* feat(web): Add project files to the Canvas Git activity by @dunay2 in https://github.com/dunay2/dvt/pull/3746
* refactor(ci): Modularize Planning DB and consolidate retained Code presentation by @dunay2 in https://github.com/dunay2/dvt/pull/3769
* test(ci): Partition Planning DB query and projection suites by responsibility by @dunay2 in https://github.com/dunay2/dvt/pull/3768
* feat(web): Integrate real dbt reference cards into Code by @dunay2 in https://github.com/dunay2/dvt/pull/3777
* fix(web): Resolve dbt references from the normal Code entry by @dunay2 in https://github.com/dunay2/dvt/pull/3778
* fix(web): Keep the activity rail available in Canvas and Code by @dunay2 in https://github.com/dunay2/dvt/pull/3779
* fix(web): Eliminate browser type errors and stabilize Code inspection by @dunay2 in https://github.com/dunay2/dvt/pull/3788
* ci(ci): Partition controlled browser evidence across existing CI shards by @dunay2 in https://github.com/dunay2/dvt/pull/3795
* ci(ci): Balance available browser evidence within existing shards by @dunay2 in https://github.com/dunay2/dvt/pull/3796
* perf(api): Reuse eligible native dbt analysis across queries by @dunay2 in https://github.com/dunay2/dvt/pull/3797
* ci(web): Partition Vitest and retain safe browser failure diagnostics by @dunay2 in https://github.com/dunay2/dvt/pull/3798
* fix(web): Avoid automatic retries for dbt analysis queries by @dunay2 in https://github.com/dunay2/dvt/pull/3799
* feat(web): Unify Canvas instances and project Code navigation by @dunay2 in https://github.com/dunay2/dvt/pull/3805
* feat(adapters): Integrate bounded PostgreSQL projection fusion by @dunay2 in https://github.com/dunay2/dvt/pull/3806
* refactor(ci): Share tenant-only bootstrap across protected proof runners by @dunay2 in https://github.com/dunay2/dvt/pull/3808
* feat(adapters): Complete admitted PostgreSQL presentation rules by @dunay2 in https://github.com/dunay2/dvt/pull/3809
* fix(api): Preview dbt inputs within mixed model joins by @dunay2 in https://github.com/dunay2/dvt/pull/3810
* fix(web): Preserve model samples and registered definition identities by @dunay2 in https://github.com/dunay2/dvt/pull/3811
* fix(web): Centralize native context menu suppression in the shell by @dunay2 in https://github.com/dunay2/dvt/pull/3812
* fix(web): Keep missing Model inputs editable for explicit repair by @dunay2 in https://github.com/dunay2/dvt/pull/3813
* fix(web): Close the Code tab through its guarded editor lifecycle by @dunay2 in https://github.com/dunay2/dvt/pull/3814
* fix(web): Preserve Model layout and separate Canvas click intents by @dunay2 in https://github.com/dunay2/dvt/pull/3815
* fix(web): Remove Code tab when its session closes by @dunay2 in https://github.com/dunay2/dvt/pull/3816
* refactor(web): Consolidate Canvas surface and strategy decisions by @dunay2 in https://github.com/dunay2/dvt/pull/3817
* fix(web): Persist Explorer layout through one state machine by @dunay2 in https://github.com/dunay2/dvt/pull/3819
* refactor(web): Converge Canvas card typography and semantic visual tokens by @dunay2 in https://github.com/dunay2/dvt/pull/3820
* fix(web): Restore consistent Canvas workbench interactions by @dunay2 in https://github.com/dunay2/dvt/pull/3834
* chore(ci): Remove obsolete task-specific mechanization aliases by @dunay2 in https://github.com/dunay2/dvt/pull/3835
* perf(ci): Remove duplicate validation and unblock integration proofs by @dunay2 in https://github.com/dunay2/dvt/pull/3836
* feat(web): Add compatible model identity icons by @dunay2 in https://github.com/dunay2/dvt/pull/3838
* feat(web): Edit model identity directly from Canvas icons by @dunay2 in https://github.com/dunay2/dvt/pull/3841
* perf(ci): Partition selected Web suites across hosted PR jobs by @dunay2 in https://github.com/dunay2/dvt/pull/3843
* chore(deps): Consolidate reviewed runtime and CI dependencies by @dunay2 in https://github.com/dunay2/dvt/pull/3844


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.20.1...v0.21.0

## 0.20.1 (2026-10-27)

## What's Changed
* fix(ci): Integrate retained Chromium diagnostics with shared source authority by @dunay2 in https://github.com/dunay2/dvt/pull/3736


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.20.0...v0.20.1

## 0.20.0 (2026-10-27)

## What's Changed
* feat(api): Complete the bounded DuckDB native runtime foundation by @dunay2 in https://github.com/dunay2/dvt/pull/3619
* docs(docs): Retire 100 obsolete documents and reconcile their consumers by @dunay2 in https://github.com/dunay2/dvt/pull/3633
* docs(docs): Retire another 100 historical validation receipts by @dunay2 in https://github.com/dunay2/dvt/pull/3637
* docs(docs): Retire a third batch of 100 historical documents by @dunay2 in https://github.com/dunay2/dvt/pull/3639
* docs(docs): Retire a fourth batch of 100 historical documents by @dunay2 in https://github.com/dunay2/dvt/pull/3641
* docs(docs): Consolidate 100 scenario and domain pages by @dunay2 in https://github.com/dunay2/dvt/pull/3649
* docs(docs): Consolidate manuals and retire orphan visual evidence by @dunay2 in https://github.com/dunay2/dvt/pull/3650
* docs(docs): Colocate 100 independent risk records by @dunay2 in https://github.com/dunay2/dvt/pull/3651
* docs(docs): Colocate 85 risks and 15 supporting architecture documents by @dunay2 in https://github.com/dunay2/dvt/pull/3653
* feat(docs): Reconcile current document metadata without replacing evidence by @dunay2 in https://github.com/dunay2/dvt/pull/3652
* docs(docs): Retire obsolete maps and completed delivery documents only by @dunay2 in https://github.com/dunay2/dvt/pull/3654
* docs(docs): Retire 21 completed documentary records by @dunay2 in https://github.com/dunay2/dvt/pull/3655
* docs(docs): Retire 38 historical receipts and obsolete traceability stubs by @dunay2 in https://github.com/dunay2/dvt/pull/3657
* docs(docs): Retire empty documentation navigation remnants by @dunay2 in https://github.com/dunay2/dvt/pull/3658
* fix(web): Restore Canvas presentation and protect model dependencies by @dunay2 in https://github.com/dunay2/dvt/pull/3627
* refactor(web): Centralize relational navigation decisions by @dunay2 in https://github.com/dunay2/dvt/pull/3663
* fix(temporal): Preserve confirmed sibling outcomes on layer failure by @dunay2 in https://github.com/dunay2/dvt/pull/3664
* fix(temporal): Enforce plan-wide concurrency at activity admission by @dunay2 in https://github.com/dunay2/dvt/pull/3665
* chore(ci): Bump the codeql group across 1 directory with 2 updates by @dependabot[bot] in https://github.com/dunay2/dvt/pull/3427
* feat(contracts): Define LOCAL generation metadata contracts by @dunay2 in https://github.com/dunay2/dvt/pull/3671
* fix(web): Start deferred route imports before mount by @dunay2 in https://github.com/dunay2/dvt/pull/3687
* chore(ci): Update CodeQL actions to v4.39.0 by @dependabot[bot] in https://github.com/dunay2/dvt/pull/3686
* fix(docs): Replace documentary references through the audited rail by @dunay2 in https://github.com/dunay2/dvt/pull/3692
* fix(temporal): Drain worker before closing runtime resources by @dunay2 in https://github.com/dunay2/dvt/pull/3693
* fix(temporal): Propagate worker termination and preserve cleanup failures by @dunay2 in https://github.com/dunay2/dvt/pull/3695
* fix(web): Keep source catalog selection inside its viewport by @dunay2 in https://github.com/dunay2/dvt/pull/3688
* fix(web): Preserve shared analysis and pending Canvas editors by @dunay2 in https://github.com/dunay2/dvt/pull/3701
* fix(web): Reconcile session publication and browser execution lifecycles by @dunay2 in https://github.com/dunay2/dvt/pull/3689
* test(web): Retain the validated run route in dbt browser evidence by @dunay2 in https://github.com/dunay2/dvt/pull/3702
* feat(api): Compose governed PostgreSQL to LOCAL capture by @dunay2 in https://github.com/dunay2/dvt/pull/3680
* feat(web): Integrate PostgreSQL Sink publication and preserve focus ownership by @dunay2 in https://github.com/dunay2/dvt/pull/3703
* fix(web): Preserve Canvas creation failures and native test prerequisites by @dunay2 in https://github.com/dunay2/dvt/pull/3704
* perf(planner): Avoid repeated graph preparation and intermediate SQL rendering by @dunay2 in https://github.com/dunay2/dvt/pull/3707
* fix(ci): Exclude auxiliary worktrees from generated documentation scans by @dunay2 in https://github.com/dunay2/dvt/pull/3709
* fix(web): Preserve retry after source search page failure by @dunay2 in https://github.com/dunay2/dvt/pull/3711
* fix(docs): Resolve component files from current Git inventory by @dunay2 in https://github.com/dunay2/dvt/pull/3712
* refactor(ci): Unify component responsibility ownership and validation by @dunay2 in https://github.com/dunay2/dvt/pull/3713
* fix(ci): Reuse tooling crypto authority and validate its affected consumers by @dunay2 in https://github.com/dunay2/dvt/pull/3714
* fix(ci): Reconcile current component reads and Planning DB bootstrap by @dunay2 in https://github.com/dunay2/dvt/pull/3715
* fix(web): Make Canvas source authoring and execution consistent by @dunay2 in https://github.com/dunay2/dvt/pull/3719
* fix(web): Integrate Canvas recovery, governance and tooling changes by @dunay2 in https://github.com/dunay2/dvt/pull/3726


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.19.0...v0.20.0

## 0.19.0 (2026-10-12)

## What's Changed
* feat(web): Add movable Model composition workbench by @dunay2 in https://github.com/dunay2/dvt/pull/3424
* feat(web): Compose dataset transformations in a dedicated Transform card by @dunay2 in https://github.com/dunay2/dvt/pull/3423
* feat(web): Complete producer-consumer semantic authoring by @dunay2 in https://github.com/dunay2/dvt/pull/3436
* perf(ci): Persist new Turbo results across workflow runs by @dunay2 in https://github.com/dunay2/dvt/pull/3438
* perf(ci): Reject invalid PR metadata before dependency setup by @dunay2 in https://github.com/dunay2/dvt/pull/3440
* fix(ci): Require event-scoped Code Quality outcomes by @dunay2 in https://github.com/dunay2/dvt/pull/3441
* feat(web): Add visual Transform Formula Builder by @dunay2 in https://github.com/dunay2/dvt/pull/3433
* perf(web): Reuse Node environment in Canvas focus suites by @dunay2 in https://github.com/dunay2/dvt/pull/3444
* feat(transform): Admit governed bigint DIVIDE formulas by @dunay2 in https://github.com/dunay2/dvt/pull/3443
* chore(web): Retire unused JOIN normalization proposal by @dunay2 in https://github.com/dunay2/dvt/pull/3447
* fix(web): Restore Canvas preview and source output boundaries by @dunay2 in https://github.com/dunay2/dvt/pull/3450
* fix(web): Keep relational cards anchored during drag by @dunay2 in https://github.com/dunay2/dvt/pull/3453
* feat(web): Integrate field flow and assisted Transform editor by @dunay2 in https://github.com/dunay2/dvt/pull/3455
* feat(web): Complete catalog SQL authoring and progressive verticals by @dunay2 in https://github.com/dunay2/dvt/pull/3457
* fix(web): Retire completed wiring snapshots that duplicate Transform output by @dunay2 in https://github.com/dunay2/dvt/pull/3460
* fix(web): Preserve source identity and separate authoring responsibilities by @dunay2 in https://github.com/dunay2/dvt/pull/3461
* feat(web): Replace Source column split view with focused detail by @dunay2 in https://github.com/dunay2/dvt/pull/3462
* feat(web): Select fields through canonical tree gestures by @dunay2 in https://github.com/dunay2/dvt/pull/3463
* fix(web): Generalize Transform expression removal and field-driven connections by @dunay2 in https://github.com/dunay2/dvt/pull/3464
* fix(web): Expose calculated expressions in Transform Output by @dunay2 in https://github.com/dunay2/dvt/pull/3465
* feat(web): Chain staged Transform fields by @dunay2 in https://github.com/dunay2/dvt/pull/3466
* fix(web): Verify live Transform chaining and staged card sizing by @dunay2 in https://github.com/dunay2/dvt/pull/3467
* docs(docs): Consolidate superseded document retirements by @dunay2 in https://github.com/dunay2/dvt/pull/3412
* docs(architecture): Define workflow failure handling model by @dunay2 in https://github.com/dunay2/dvt/pull/3164
* refactor(web): Generalize staged Canvas composition by @dunay2 in https://github.com/dunay2/dvt/pull/3473
* refactor(web): Dispatch staged configuration by composition strategy by @dunay2 in https://github.com/dunay2/dvt/pull/3482
* refactor(web): Route staged editors through composition contract by @dunay2 in https://github.com/dunay2/dvt/pull/3486
* refactor(web): Simplify Workbench semantic draft readiness by @dunay2 in https://github.com/dunay2/dvt/pull/3488
* refactor(web): Audit shared composition and preserve no-op commands by @dunay2 in https://github.com/dunay2/dvt/pull/3490
* test(web): Prove general composition sequences and protect readonly commands by @dunay2 in https://github.com/dunay2/dvt/pull/3491
* refactor(web): Hard-cut obsolete guided composition factories by @dunay2 in https://github.com/dunay2/dvt/pull/3492
* fix(engine): Preserve start authority and isolate concerns by @dunay2 in https://github.com/dunay2/dvt/pull/3493
* test(web): Preserve visual boundary proof across equivalent prose by @dunay2 in https://github.com/dunay2/dvt/pull/3499
* fix(ci): Enforce real engine coverage evidence by @dunay2 in https://github.com/dunay2/dvt/pull/3497
* ci(ci): Run engine tests once with scope-complete evidence by @dunay2 in https://github.com/dunay2/dvt/pull/3500
* fix(ci): Close domain dependency boundary bypasses by @dunay2 in https://github.com/dunay2/dvt/pull/3501
* fix(contracts): Require explicit capability admission postures by @dunay2 in https://github.com/dunay2/dvt/pull/3502
* fix(web): Resolve Canvas connection provenance across every input by @dunay2 in https://github.com/dunay2/dvt/pull/3503
* fix(temporal): Reject duplicate retained workflow identities by @dunay2 in https://github.com/dunay2/dvt/pull/3505
* fix(engine): Fence start ownership and reconcile unknown outcomes without redispatch by @dunay2 in https://github.com/dunay2/dvt/pull/3506
* test(temporal): Prove safe retry admission boundaries by @dunay2 in https://github.com/dunay2/dvt/pull/3507
* fix(web): Make Source preview publication-safe by @dunay2 in https://github.com/dunay2/dvt/pull/3509
* fix(web): Preserve nested formula lineage through reopen by @dunay2 in https://github.com/dunay2/dvt/pull/3520
* fix(web): Keep cancelled card movement out of confirmed layout by @dunay2 in https://github.com/dunay2/dvt/pull/3522
* fix(web): Invalidate relational analysis across producer dependencies by @dunay2 in https://github.com/dunay2/dvt/pull/3524
* fix(web): Retain manual relational layout across Apply and reopen by @dunay2 in https://github.com/dunay2/dvt/pull/3527
* fix(contracts): Require complete pending Read field identity coverage by @dunay2 in https://github.com/dunay2/dvt/pull/3529
* fix(web): Retire scalar function authoring inside JOIN by @dunay2 in https://github.com/dunay2/dvt/pull/3531
* refactor(web): Retire obsolete card scalar editor by @dunay2 in https://github.com/dunay2/dvt/pull/3532
* feat(contracts): Define explicit LIVE and LOCAL data access contracts by @dunay2 in https://github.com/dunay2/dvt/pull/3533
* feat(ci): Separate local application, demo, and proof data by @dunay2 in https://github.com/dunay2/dvt/pull/3539
* test(web): Retire obsolete JOIN function authoring expectation by @dunay2 in https://github.com/dunay2/dvt/pull/3541
* perf(ci): Cache runtime dependency preparation without widening scope by @dunay2 in https://github.com/dunay2/dvt/pull/3542
* perf(web): Preserve test obligations and deduplicate Canvas suites by @dunay2 in https://github.com/dunay2/dvt/pull/3543
* docs(docs): Retire historical proposal backlog by @dunay2 in https://github.com/dunay2/dvt/pull/3489
* fix(ci): Isolate Git test fixtures and retire stale documentation expectations by @dunay2 in https://github.com/dunay2/dvt/pull/3545
* test(ci): Retire stale planning-document dependencies from architecture tests by @dunay2 in https://github.com/dunay2/dvt/pull/3546
* perf(ci): Share package test setup without weakening failure reporting by @dunay2 in https://github.com/dunay2/dvt/pull/3544
* fix(ci): Complete clean bootstrap and remove redundant validation by @dunay2 in https://github.com/dunay2/dvt/pull/3547
* fix(ci): Validate governed source authority without imports by @dunay2 in https://github.com/dunay2/dvt/pull/3550
* test(ci): Retire obsolete browser proof without losing governed evidence by @dunay2 in https://github.com/dunay2/dvt/pull/3551
* fix(ci): Route browser changes to real evidence and reuse runtime builds by @dunay2 in https://github.com/dunay2/dvt/pull/3552
* feat(web): Show Source LIVE provenance and explicit preview refresh by @dunay2 in https://github.com/dunay2/dvt/pull/3554
* feat(web): Complete Transform LIVE provenance and refresh by @dunay2 in https://github.com/dunay2/dvt/pull/3556
* fix(ci): Avoid repeated validation from generated browser evidence by @dunay2 in https://github.com/dunay2/dvt/pull/3562
* fix(ci): Avoid product test fan-out for root release metadata by @dunay2 in https://github.com/dunay2/dvt/pull/3563
* fix(ci): Classify workspace metadata through the shared scope policy by @dunay2 in https://github.com/dunay2/dvt/pull/3564
* refactor(ci): Consolidate CI scope acquisition behind one entrypoint by @dunay2 in https://github.com/dunay2/dvt/pull/3565
* fix(ci): Emit CodeQL scope for every selected event by @dunay2 in https://github.com/dunay2/dvt/pull/3566
* fix(web): Integrate canonical disconnection and separate Canvas shell concerns by @dunay2 in https://github.com/dunay2/dvt/pull/3567
* fix(ci): Preserve cross-module architecture evidence for Web source edits by @dunay2 in https://github.com/dunay2/dvt/pull/3568
* fix(web): Preserve canonical Transform Output state on Canvas cards by @dunay2 in https://github.com/dunay2/dvt/pull/3569
* fix(web): Preserve accessible Canvas and Model workspace panels by @dunay2 in https://github.com/dunay2/dvt/pull/3570
* refactor(web): Retire unreachable inspector Transform initialization by @dunay2 in https://github.com/dunay2/dvt/pull/3571
* fix(web): Preserve column view across Canvas reprojection by @dunay2 in https://github.com/dunay2/dvt/pull/3573
* refactor(web): Remove parallel inspector relational editing by @dunay2 in https://github.com/dunay2/dvt/pull/3574
* fix(web): Preserve Model keyboard focus and narrow workspace tabs by @dunay2 in https://github.com/dunay2/dvt/pull/3575
* ci(ci): Run static checks before expensive acceptance by @dunay2 in https://github.com/dunay2/dvt/pull/3581
* feat(web): Complete compact previews and the V1 execution hard cut by @dunay2 in https://github.com/dunay2/dvt/pull/3580
* feat(web): Support ordered N-input UNION in the Model Workbench by @dunay2 in https://github.com/dunay2/dvt/pull/3592
* fix(web): Preserve calculated-field dependencies within Transform by @dunay2 in https://github.com/dunay2/dvt/pull/3595
* refactor(web): Consolidate Canvas fixture consumers and close stale authoring paths by @dunay2 in https://github.com/dunay2/dvt/pull/3597
* fix(web): Preserve Run publication identity and close browser evidence admission by @dunay2 in https://github.com/dunay2/dvt/pull/3600
* fix(web): Explain preview admission outside the output plan by @dunay2 in https://github.com/dunay2/dvt/pull/3605
* fix(ci): Reuse verified immutable PostgreSQL image archives by @dunay2 in https://github.com/dunay2/dvt/pull/3609
* fix(web): Confirm dependent card removal inline by @dunay2 in https://github.com/dunay2/dvt/pull/3607
* feat(web): Improve Canvas source instances and inspector workflows by @dunay2 in https://github.com/dunay2/dvt/pull/3616
* docs(docs): Retire obsolete plans while preserving active validation authorities by @dunay2 in https://github.com/dunay2/dvt/pull/3602
* chore(planner): Integrate isolated scheduling strategy laboratory by @dunay2 in https://github.com/dunay2/dvt/pull/3617


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.18.0...v0.19.0

## 0.18.0 (2026-09-25)

## What's Changed
* fix(planner): Preserve referenced feature rails by @dunay2 in https://github.com/dunay2/dvt/pull/3132
* docs(docs): Retire redundant planning dashboards by @dunay2 in https://github.com/dunay2/dvt/pull/3105
* fix(ci): Restore HET1 MinIO image pull by @dunay2 in https://github.com/dunay2/dvt/pull/3129
* feat(web): Add catalog-driven expression composer by @dunay2 in https://github.com/dunay2/dvt/pull/3131
* fix(web): Preserve Canvas authoring outcomes by @dunay2 in https://github.com/dunay2/dvt/pull/3134
* fix(web): Preserve typed expression rejection reasons by @dunay2 in https://github.com/dunay2/dvt/pull/3138
* refactor(web): Align column authoring command runner boundary by @dunay2 in https://github.com/dunay2/dvt/pull/3139
* fix(web): Preserve calculated outputs when excluding a column by @dunay2 in https://github.com/dunay2/dvt/pull/3142
* feat(web): Unify JOIN predicates and support null checks by @dunay2 in https://github.com/dunay2/dvt/pull/3143
* fix(web): Restore physical field selection beside calculated outputs by @dunay2 in https://github.com/dunay2/dvt/pull/3145
* fix(web): Preserve Canvas node measurements during field edits by @dunay2 in https://github.com/dunay2/dvt/pull/3147
* fix(web): Preserve calculated upstream field selection by @dunay2 in https://github.com/dunay2/dvt/pull/3148
* feat(api): Enable N-input JOIN Preview through the protected workload rail by @dunay2 in https://github.com/dunay2/dvt/pull/3154
* refactor(web): Extract INNER JOIN source candidate resolution by @dunay2 in https://github.com/dunay2/dvt/pull/3140
* chore(ci): Bump CodeQL actions to 4.38.0 by @dependabot[bot] in https://github.com/dunay2/dvt/pull/3153
* fix(adapters): Preserve rejected plan identity when Preview is repeated by @dunay2 in https://github.com/dunay2/dvt/pull/3166
* fix(contracts): Enforce native DVT Transform validation by @dunay2 in https://github.com/dunay2/dvt/pull/3169
* fix(web): Keep calculated-column controls inside the Canvas interaction boundary by @dunay2 in https://github.com/dunay2/dvt/pull/3171
* fix(web): Restore JOIN card output selection and ordering by @dunay2 in https://github.com/dunay2/dvt/pull/3174
* fix(web): Restore Transform card and field entry points by @dunay2 in https://github.com/dunay2/dvt/pull/3176
* fix(web): Allow the operational drawer to expand for semantic editing by @dunay2 in https://github.com/dunay2/dvt/pull/3178
* fix(web): Allow clearing the final JOIN output by @dunay2 in https://github.com/dunay2/dvt/pull/3183
* test(web): Synchronize Canvas authoring bootstrap notifications by @dunay2 in https://github.com/dunay2/dvt/pull/3187
* fix(web): Compact Source column inspector typography by @dunay2 in https://github.com/dunay2/dvt/pull/3188
* fix(web): Restore Transform double-click data entry by @dunay2 in https://github.com/dunay2/dvt/pull/3189
* feat(web): Author explicit Transform result destinations by @dunay2 in https://github.com/dunay2/dvt/pull/3190
* feat(contracts): Add terminal Transform Run workload v2 by @dunay2 in https://github.com/dunay2/dvt/pull/3191
* feat(temporal): Execute DVT PostgreSQL operational workloads by @dunay2 in https://github.com/dunay2/dvt/pull/3192
* fix(ci): Keep feature mechanization validation read-only by @dunay2 in https://github.com/dunay2/dvt/pull/3193
* fix(web): Preserve chained Transform semantics in derived PostgreSQL SQL by @dunay2 in https://github.com/dunay2/dvt/pull/3194
* fix(temporal): Enable native DVT PostgreSQL execution by @dunay2 in https://github.com/dunay2/dvt/pull/3195
* feat(web): Show DVT PostgreSQL run evidence by @dunay2 in https://github.com/dunay2/dvt/pull/3196
* test(web): Prove DVT run evidence survives reload by @dunay2 in https://github.com/dunay2/dvt/pull/3197
* test(web): Prove stale DVT Preview cannot start a run by @dunay2 in https://github.com/dunay2/dvt/pull/3198
* test(web): Prove N-input DVT PostgreSQL Run by @dunay2 in https://github.com/dunay2/dvt/pull/3199
* test(web): Prove unsupported DVT view rejection by @dunay2 in https://github.com/dunay2/dvt/pull/3200
* test(web): Prove cross-scope StartRun rejection by @dunay2 in https://github.com/dunay2/dvt/pull/3201
* fix(api): Sanitize corrupt PlanRef rejection by @dunay2 in https://github.com/dunay2/dvt/pull/3202
* test(web): Prove denied StartRun action by @dunay2 in https://github.com/dunay2/dvt/pull/3203
* fix(web): Surface unavailable Canvas runtime by @dunay2 in https://github.com/dunay2/dvt/pull/3224
* feat(web): Show authoritative Transform output rows by @dunay2 in https://github.com/dunay2/dvt/pull/3231
* docs(docs): Remove historical archives and obsolete documentation tooling by @dunay2 in https://github.com/dunay2/dvt/pull/3223
* fix(web): Keep a data tab for each Canvas card by @dunay2 in https://github.com/dunay2/dvt/pull/3234
* fix(web): Align a new Transform card with its effective properties by @dunay2 in https://github.com/dunay2/dvt/pull/3236
* feat(web): Preview Transform rows without publication by @dunay2 in https://github.com/dunay2/dvt/pull/3238
* fix(adapters): Project unary Substrait chains from canonical plan by @dunay2 in https://github.com/dunay2/dvt/pull/3239
* fix(web): Offer upstream fields as Transform expression inputs by @dunay2 in https://github.com/dunay2/dvt/pull/3241
* feat(web): Converge relational composition authoring by @dunay2 in https://github.com/dunay2/dvt/pull/3258
* fix(web): Prevent stale semantics after Source changes by @dunay2 in https://github.com/dunay2/dvt/pull/3260
* fix(web): Show all Source fields during pending composition by @dunay2 in https://github.com/dunay2/dvt/pull/3272
* fix(web): Allow admitted Transform filter comparisons by @dunay2 in https://github.com/dunay2/dvt/pull/3274
* fix(web): Hide filters during pending relational composition by @dunay2 in https://github.com/dunay2/dvt/pull/3273
* fix(web): Require explicit N-source JOIN inputs by @dunay2 in https://github.com/dunay2/dvt/pull/3275
* refactor(web): Extract binary INNER JOIN entry resolution by @dunay2 in https://github.com/dunay2/dvt/pull/3172
* feat(web): Project canonical Canvas relational tree by @dunay2 in https://github.com/dunay2/dvt/pull/3276
* feat(web): Add global relational-tree workbench by @dunay2 in https://github.com/dunay2/dvt/pull/3277
* feat(web): Enable guided relational authoring in tree workbench by @dunay2 in https://github.com/dunay2/dvt/pull/3278
* fix(web): Move relational authoring into draggable center blocks by @dunay2 in https://github.com/dunay2/dvt/pull/3279
* fix(web): Make relational authoring entry points visible by @dunay2 in https://github.com/dunay2/dvt/pull/3280
* docs(docs): Remove retired planning history and triage snapshots by @dunay2 in https://github.com/dunay2/dvt/pull/3232
* fix(web): Preserve column order across identity changes by @dunay2 in https://github.com/dunay2/dvt/pull/3281
* fix(web): Adopt canonical order for schema replacements by @dunay2 in https://github.com/dunay2/dvt/pull/3283
* docs(docs): Remove explicitly superseded runtime proposals by @dunay2 in https://github.com/dunay2/dvt/pull/3282
* docs(docs): Clarify ARC artifact selection without weakening policy by @dunay2 in https://github.com/dunay2/dvt/pull/3285
* fix(web): Scale the relational tree workbench by @dunay2 in https://github.com/dunay2/dvt/pull/3284
* feat(web): Scale relational authoring across connected sources by @dunay2 in https://github.com/dunay2/dvt/pull/3286
* docs(docs): Retire historical efficiency playbook and its consumers by @dunay2 in https://github.com/dunay2/dvt/pull/3288
* docs(docs): Retire superseded runtime delivery plans by @dunay2 in https://github.com/dunay2/dvt/pull/3297
* docs(docs): Retire legacy sprint boards and task-governance remnants by @dunay2 in https://github.com/dunay2/dvt/pull/3299
* docs(docs): Retire historical editorial closeouts by @dunay2 in https://github.com/dunay2/dvt/pull/3300
* fix(web): Use link icon for relational joins by @dunay2 in https://github.com/dunay2/dvt/pull/3287
* chore(deps-dev): Bump @vitejs/plugin-react from 6.0.1 to 6.1.1 by @dependabot[bot] in https://github.com/dunay2/dvt/pull/3030
* chore(deps-dev): Bump turbo from 2.9.6 to 2.10.12 by @dependabot[bot] in https://github.com/dunay2/dvt/pull/3031
* docs(docs): Retire historical atlas and superseded Canvas guidance by @dunay2 in https://github.com/dunay2/dvt/pull/3303
* feat(web): Add revision-aware semantic Model editor by @dunay2 in https://github.com/dunay2/dvt/pull/3301
* docs(docs): Retire obsolete review snapshots and completed journals by @dunay2 in https://github.com/dunay2/dvt/pull/3304
* docs(docs): Retire obsolete refactor journals by @dunay2 in https://github.com/dunay2/dvt/pull/3305
* feat(web): Admit LEFT JOIN end to end by @dunay2 in https://github.com/dunay2/dvt/pull/3310
* docs(docs): Retire obsolete HTTP Canvas and planning journals by @dunay2 in https://github.com/dunay2/dvt/pull/3306
* docs(docs): Retire obsolete contract and CI journals by @dunay2 in https://github.com/dunay2/dvt/pull/3314
* docs(docs): Retire obsolete Canvas session journals by @dunay2 in https://github.com/dunay2/dvt/pull/3315
* feat(web): Add RIGHT and FULL OUTER JOIN end to end by @dunay2 in https://github.com/dunay2/dvt/pull/3316
* feat(web): Add UNION DISTINCT end to end by @dunay2 in https://github.com/dunay2/dvt/pull/3321
* docs(docs): Retire obsolete runtime maintenance journals by @dunay2 in https://github.com/dunay2/dvt/pull/3323
* feat(web): Add semi and anti join family by @dunay2 in https://github.com/dunay2/dvt/pull/3326
* feat(web): Add explicit CrossRel product path by @dunay2 in https://github.com/dunay2/dvt/pull/3327
* docs(docs): Retire obsolete runtime and dbt delivery journals by @dunay2 in https://github.com/dunay2/dvt/pull/3325
* docs(docs): Retire obsolete governance capture journals by @dunay2 in https://github.com/dunay2/dvt/pull/3328
* fix(web): Preserve LEFT JOIN semantics and workload replay by @dunay2 in https://github.com/dunay2/dvt/pull/3329
* fix(web): Stabilize relational composition and projection by @dunay2 in https://github.com/dunay2/dvt/pull/3331
* feat(web): Admit INTERSECT and EXCEPT DISTINCT end to end by @dunay2 in https://github.com/dunay2/dvt/pull/3332
* feat(web): Admit INTERSECT ALL and EXCEPT ALL end to end by @dunay2 in https://github.com/dunay2/dvt/pull/3333
* feat(web): Add canonical Sort and Fetch authoring by @dunay2 in https://github.com/dunay2/dvt/pull/3334
* fix(web): Confirm Apply before Model navigation by @dunay2 in https://github.com/dunay2/dvt/pull/3335
* fix(web): Recover unsupported Substrait inspection locally by @dunay2 in https://github.com/dunay2/dvt/pull/3336
* fix(web): Preserve Canvas output control focus by @dunay2 in https://github.com/dunay2/dvt/pull/3337
* fix(web): Preserve semantic selections and Canvas viewport by @dunay2 in https://github.com/dunay2/dvt/pull/3338
* fix(web): Route relational authoring through the semantic editor by @dunay2 in https://github.com/dunay2/dvt/pull/3339
* fix(web): Preserve JOIN identity across relational wrappers by @dunay2 in https://github.com/dunay2/dvt/pull/3340
* refactor(web): Unify relational operation presentation by @dunay2 in https://github.com/dunay2/dvt/pull/3341
* feat(web): Stabilize semantic workbench and group operation discovery by @dunay2 in https://github.com/dunay2/dvt/pull/3346
* fix(web): Preserve canonical source occurrence identity through JOIN edits by @dunay2 in https://github.com/dunay2/dvt/pull/3347
* feat(web): Add explicit source occurrence controls by @dunay2 in https://github.com/dunay2/dvt/pull/3349
* fix(web): Prevent Sort and Fetch inspection crash after Apply by @dunay2 in https://github.com/dunay2/dvt/pull/3351
* fix(web): Stabilize canonical Canvas composition and inspection by @dunay2 in https://github.com/dunay2/dvt/pull/3353
* fix(web): Prove persisted semantic editing through live Preview and Run by @dunay2 in https://github.com/dunay2/dvt/pull/3355
* fix(ci): Harden comparison evidence and remove redundant validation work by @dunay2 in https://github.com/dunay2/dvt/pull/3356
* chore(ci): Bump the codeql group with 2 updates by @dependabot[bot] in https://github.com/dunay2/dvt/pull/3344
* chore(deps-dev): Bump the linting group across 1 directory with 5 updates by @dependabot[bot] in https://github.com/dunay2/dvt/pull/3029
* fix(web): Preserve column menu lifecycle across reopen by @dunay2 in https://github.com/dunay2/dvt/pull/3357
* docs(docs): Retire obsolete build and startup journals by @dunay2 in https://github.com/dunay2/dvt/pull/3348
* feat(web): Inspect canonical expressions and execute card data explicitly by @dunay2 in https://github.com/dunay2/dvt/pull/3358
* fix(web): Bind Model card samples to the saved revision by @dunay2 in https://github.com/dunay2/dvt/pull/3368
* refactor(adapters): Compose PostgreSQL execution from canonical Substrait relations by @dunay2 in https://github.com/dunay2/dvt/pull/3372
* refactor(web): Converge Workbench reads on canonical relation analysis by @dunay2 in https://github.com/dunay2/dvt/pull/3373
* feat(web): Share bounded incremental relation analysis in the Workbench by @dunay2 in https://github.com/dunay2/dvt/pull/3375
* docs(docs): Integrate historical cleanup and planning reference cuts by @dunay2 in https://github.com/dunay2/dvt/pull/3387
* refactor(web): Converge Canvas fields on shared Substrait analysis by @dunay2 in https://github.com/dunay2/dvt/pull/3405
* docs(docs): Retire high confidence historical evidence by @dunay2 in https://github.com/dunay2/dvt/pull/3381
* docs(docs): Retire 100 historical implementation journals by @dunay2 in https://github.com/dunay2/dvt/pull/3406
* refactor(web): Compose Sort and Fetch on selected relations by @dunay2 in https://github.com/dunay2/dvt/pull/3411
* docs(docs): Retire historical support documents and reconcile test consumers by @dunay2 in https://github.com/dunay2/dvt/pull/3413
* refactor(web): Hardcut shape-specific relation authoring by @dunay2 in https://github.com/dunay2/dvt/pull/3414
* feat(web): Inspect relations before explicit editing by @dunay2 in https://github.com/dunay2/dvt/pull/3415
* chore(deps): Bump @radix-ui/react-menubar from 1.1.21 to 1.1.24 by @dependabot[bot] in https://github.com/dunay2/dvt/pull/3152
* chore(deps-dev): Bump @testing-library/dom to 10.4.2 by @dependabot[bot] in https://github.com/dunay2/dvt/pull/3343
* chore(deps-dev): Bump @types/node from 26.1.1 to 26.6.2 in the typescript group across 1 directory by @dependabot[bot] in https://github.com/dunay2/dvt/pull/3028
* chore(deps): Bump the temporal group across 1 directory with 5 updates by @dependabot[bot] in https://github.com/dunay2/dvt/pull/3345


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.17.0...v0.18.0

## 0.17.0 (2026-09-11)

## What's Changed
* fix(web): Enforce Canvas authoring field budgets without input loss by @dunay2 in https://github.com/dunay2/dvt/pull/3088
* fix(web): Restore Canvas menu and output controls by @dunay2 in https://github.com/dunay2/dvt/pull/3099
* fix(web): Preserve Model output identity after column reorder by @dunay2 in https://github.com/dunay2/dvt/pull/3100
* fix(web): Restore timestamp options in the Canvas column menu by @dunay2 in https://github.com/dunay2/dvt/pull/3102
* docs(docs): Hard-cut obsolete AI planning authorities by @dunay2 in https://github.com/dunay2/dvt/pull/3085
* fix(web): Make Source output state consistent by @dunay2 in https://github.com/dunay2/dvt/pull/3107
* feat(web): Add semantic join workbench by @dunay2 in https://github.com/dunay2/dvt/pull/3111
* fix(web): Preserve Source columns after semantic rejection by @dunay2 in https://github.com/dunay2/dvt/pull/3113
* feat(api): Preview protected terminal Transforms by @dunay2 in https://github.com/dunay2/dvt/pull/3114
* fix(web): Restore deterministic Canvas presentation baseline by @dunay2 in https://github.com/dunay2/dvt/pull/3121
* feat(web): Integrate semantic Transform Focus into Canvas drawer by @dunay2 in https://github.com/dunay2/dvt/pull/3122
* fix(web): Standardize project creation dialog hierarchy by @dunay2 in https://github.com/dunay2/dvt/pull/3090


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.16.0...v0.17.0

## 0.16.0 (2026-09-09)

## What's Changed
* perf(web): Load source catalogs by schema on demand by @dunay2 in https://github.com/dunay2/dvt/pull/3040
* docs(web): Publish style guide v0.2 by @dunay2 in https://github.com/dunay2/dvt/pull/3044
* docs(web): Bind database identity to card query rail by @dunay2 in https://github.com/dunay2/dvt/pull/3045
* fix(web): Restore column context and structured field editing by @dunay2 in https://github.com/dunay2/dvt/pull/3047
* fix(web): Restore structured column lifecycle by @dunay2 in https://github.com/dunay2/dvt/pull/3055
* docs(docs): Separate structured field user stories by @dunay2 in https://github.com/dunay2/dvt/pull/3056
* fix(web): Preserve column mappings with additional Sources by @dunay2 in https://github.com/dunay2/dvt/pull/3058
* feat(web): Add direct column aliases by @dunay2 in https://github.com/dunay2/dvt/pull/3059
* fix(web): Preserve non-null row-number output by @dunay2 in https://github.com/dunay2/dvt/pull/3061
* fix(web): Restore Transform card controls and column menus by @dunay2 in https://github.com/dunay2/dvt/pull/3062
* fix(web): Keep Transform runtime facts visible by @dunay2 in https://github.com/dunay2/dvt/pull/3063
* fix(web): Delegate Source Import loading presentation by @dunay2 in https://github.com/dunay2/dvt/pull/3064
* feat(web): Create reusable algebraic Canvas outputs by @dunay2 in https://github.com/dunay2/dvt/pull/3065
* fix(web): Restore native Model chain connections by @dunay2 in https://github.com/dunay2/dvt/pull/3066
* fix(web): Preserve Model output authoring across Canvas chains by @dunay2 in https://github.com/dunay2/dvt/pull/3073
* feat(web): Reorder Source Inspector columns and outputs by @dunay2 in https://github.com/dunay2/dvt/pull/3079
* fix(web): Stack Model relationships and reorder Workbench tabs by @dunay2 in https://github.com/dunay2/dvt/pull/3081
* perf(web): Decouple Canvas geometry from semantic projections by @dunay2 in https://github.com/dunay2/dvt/pull/3082


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.15.0...v0.16.0

## 0.15.0 (2026-09-07)

## What's Changed
* feat(web): Center Canvas nodes from the minimap by @dunay2 in https://github.com/dunay2/dvt/pull/2914
* docs(docs): Define PostgreSQL backup and recovery contract by @dunay2 in https://github.com/dunay2/dvt/pull/2880
* fix(web): Keep column composition menu open until explicit dismissal by @dunay2 in https://github.com/dunay2/dvt/pull/2996
* docs(docs): Preserve bounded dbt research evidence by @dunay2 in https://github.com/dunay2/dvt/pull/2999
* fix(contracts): Harden run-execution-context sha256 fields and migrate to @dvt/crypto by @dunay2 in https://github.com/dunay2/dvt/pull/2897
* docs(docs): Align artifact terminology with the completed hard cut by @dunay2 in https://github.com/dunay2/dvt/pull/3014
* test(api): Remove unused architecture AST helper by @dunay2 in https://github.com/dunay2/dvt/pull/3015
* fix(engine): Require own preparation before reporting start failure by @dunay2 in https://github.com/dunay2/dvt/pull/3022
* fix(web): Refresh mandatory Source metadata focus by @dunay2 in https://github.com/dunay2/dvt/pull/3026
* fix(web): Remove Canvas template choice and false access warnings by @dunay2 in https://github.com/dunay2/dvt/pull/2997
* refactor(vtx2): Complete FieldId and Source rebind hard cut by @dunay2 in https://github.com/dunay2/dvt/pull/3001
* refactor(web): Derive card unary functions as new outputs by @dunay2 in https://github.com/dunay2/dvt/pull/3025
* refactor(web): Return created output identity directly by @dunay2 in https://github.com/dunay2/dvt/pull/3000
* fix(ci): Require final release integrity job by @dunay2 in https://github.com/dunay2/dvt/pull/3027


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.14.0...v0.15.0

## 0.14.0 (2026-09-06)

## What's Changed
* feat(web): Deliver structured Transform fields by @dunay2 in https://github.com/dunay2/dvt/pull/2866
* docs(docs): Freeze PostgreSQL stable-table publication contract by @dunay2 in https://github.com/dunay2/dvt/pull/2868
* feat(web): Make the Add Source dialog draggable by @dunay2 in https://github.com/dunay2/dvt/pull/2870
* fix(web): Show all selected source metadata by @dunay2 in https://github.com/dunay2/dvt/pull/2881
* fix(web): Name data tab after selected card by @dunay2 in https://github.com/dunay2/dvt/pull/2886
* feat(web): Make operational drawer tabs closable by @dunay2 in https://github.com/dunay2/dvt/pull/2888
* fix(web): Stop presenting a fixed Preview topology by @dunay2 in https://github.com/dunay2/dvt/pull/2891
* feat(web): Reposition and sort Canvas data columns by @dunay2 in https://github.com/dunay2/dvt/pull/2893
* feat(web): Add Source semantic filter authoring by @dunay2 in https://github.com/dunay2/dvt/pull/2895
* fix(ci): Prevent post-Git hooks from mutating worktrees by @dunay2 in https://github.com/dunay2/dvt/pull/2901
* refactor(web): Retire obsolete empty Canvas guide by @dunay2 in https://github.com/dunay2/dvt/pull/2898
* feat(web): Toggle source selection from table rows by @dunay2 in https://github.com/dunay2/dvt/pull/2907
* fix(web): Remove duplicate source alias presentation by @dunay2 in https://github.com/dunay2/dvt/pull/2910
* fix(web): Resolve connected model origins for execution preview by @dunay2 in https://github.com/dunay2/dvt/pull/2912
* fix(web): Keep generated Model SQL as a read-only projection by @dunay2 in https://github.com/dunay2/dvt/pull/2916
* fix(web): Keep Source semantics stable by @dunay2 in https://github.com/dunay2/dvt/pull/2918
* refactor(web): hard-cut false column lineage data (#2953) by @dunay2 in https://github.com/dunay2/dvt/pull/2959
* refactor(web): collapse duplicate dbt Canvas surface policy (#2903) by @dunay2 in https://github.com/dunay2/dvt/pull/2960
* refactor(web): collapse parallel dbt Canvas composition (#2903) by @dunay2 in https://github.com/dunay2/dvt/pull/2961
* refactor(web): retire parallel dbt Canvas controller contract (#2903) by @dunay2 in https://github.com/dunay2/dvt/pull/2962
* refactor(web): remove external dbt Canvas command traps (#2903) by @dunay2 in https://github.com/dunay2/dvt/pull/2965
* fix(web): Reconcile stale lineage hard-cut expectations by @dunay2 in https://github.com/dunay2/dvt/pull/2978
* feat(ci): Expose Planning DB through read-only MCP by @dunay2 in https://github.com/dunay2/dvt/pull/2977
* refactor(web): Retire dbt Canvas kind taxonomy (#2903) by @dunay2 in https://github.com/dunay2/dvt/pull/2968
* test(web): Reconcile retired dbt Canvas witnesses (#2903) by @dunay2 in https://github.com/dunay2/dvt/pull/2987
* refactor(web): Remove Canvas authoring mode presentation (#2903) by @dunay2 in https://github.com/dunay2/dvt/pull/2989
* perf(web): Reduce primary Vitest environment overhead by @dunay2 in https://github.com/dunay2/dvt/pull/2985
* feat(web): Implement Source Inspector A-v2 cut 1 (#2971) by @dunay2 in https://github.com/dunay2/dvt/pull/2972
* feat(web): Implement Source Inspector A-v2 Columns cut 2 (#2974) by @dunay2 in https://github.com/dunay2/dvt/pull/2976
* feat(web): Implement Source Inspector A-v2 Inputs / Outputs cut 3 (#2979) by @dunay2 in https://github.com/dunay2/dvt/pull/2981
* refactor(web): Converge Source and Model on one vocabulary by @dunay2 in https://github.com/dunay2/dvt/pull/2993
* perf(web): Stop Canvas layout writes on drag frames (#2963) by @dunay2 in https://github.com/dunay2/dvt/pull/2966
* perf(web): Decouple Canvas edge projection from drag geometry (#2964) by @dunay2 in https://github.com/dunay2/dvt/pull/2983
* perf(web): Reuse Canvas semantic graph inputs across card projection (#2964) by @dunay2 in https://github.com/dunay2/dvt/pull/2988
* perf(web): Skip idle Canvas search projection (#2964) by @dunay2 in https://github.com/dunay2/dvt/pull/2990
* refactor(web): Integrate opaque DVT semantic identity across Canvas authoring by @dunay2 in https://github.com/dunay2/dvt/pull/2991
* refactor(contracts): Separate Source logical identity from physical binding by @dunay2 in https://github.com/dunay2/dvt/pull/2992
* fix(api): Reject client drift from protected executable topology by @dunay2 in https://github.com/dunay2/dvt/pull/2984
* refactor(contracts): Consolidate runtime artifact authority by @dunay2 in https://github.com/dunay2/dvt/pull/2967


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.13.0...v0.14.0

## 0.13.0 (2026-09-03)

## What's Changed
* feat(contracts): Enforce standard-first capability admission by @dunay2 in https://github.com/dunay2/dvt/pull/2864


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.12.0...v0.13.0

## 0.12.0 (2026-09-03)

## What's Changed
* feat(contracts): Persist canonical Substrait semantic documents by @dunay2 in https://github.com/dunay2/dvt/pull/2862


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.11.2...v0.12.0

## 0.11.2 (2026-09-03)

## What's Changed
* refactor(contracts): Remove the SQL-first runtime step family by @dunay2 in https://github.com/dunay2/dvt/pull/2860


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.11.1...v0.11.2

## 0.11.1 (2026-09-03)

## What's Changed
* refactor(contracts): Remove SQL-first preview contracts by @dunay2 in https://github.com/dunay2/dvt/pull/2858


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.11.0...v0.11.1

## 0.11.0 (2026-09-03)

## What's Changed
* feat(web): Retire DVT SQL-first Canvas execution by @dunay2 in https://github.com/dunay2/dvt/pull/2855
* refactor(web): Make Substrait the sole DVT authoring authority by @dunay2 in https://github.com/dunay2/dvt/pull/2857


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.10.0...v0.11.0

## 0.10.0 (2026-09-03)

## What's Changed
* feat(web): Author Canvas columns, functions, and multi-origin composition by @dunay2 in https://github.com/dunay2/dvt/pull/2828
* feat(web): Add calculated Canvas columns by @dunay2 in https://github.com/dunay2/dvt/pull/2834
* fix(web): Remove nested Canvas code scrollbar by @dunay2 in https://github.com/dunay2/dvt/pull/2836
* fix(web): Create Canvas dependencies without confirmation by @dunay2 in https://github.com/dunay2/dvt/pull/2840
* fix(web): Limit Canvas tag length by @dunay2 in https://github.com/dunay2/dvt/pull/2842
* refactor(web): Remove duplicate inspector metrics by @dunay2 in https://github.com/dunay2/dvt/pull/2844
* fix(web): Enable keyboard deletion for selected Canvas edges by @dunay2 in https://github.com/dunay2/dvt/pull/2846
* fix(web): Advance source import after connection selection by @dunay2 in https://github.com/dunay2/dvt/pull/2848
* refactor(web): Share graph node card presentation projection by @dunay2 in https://github.com/dunay2/dvt/pull/2849
* refactor(web): Type graph node renderer data boundary by @dunay2 in https://github.com/dunay2/dvt/pull/2850
* refactor(web): Thin React Flow node adapter by @dunay2 in https://github.com/dunay2/dvt/pull/2851
* refactor(web): Centralize graph card status copy by @dunay2 in https://github.com/dunay2/dvt/pull/2852
* feat(web): Persist canvas edge execution gates by @dunay2 in https://github.com/dunay2/dvt/pull/2853
* feat(web): Add low-noise Canvas connection valve by @dunay2 in https://github.com/dunay2/dvt/pull/2854


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.9.0...v0.10.0

## 0.9.0 (2026-09-02)

## What's Changed
* fix(web): Author DBT model projection columns from Canvas by @dunay2 in https://github.com/dunay2/dvt/pull/2821
* feat(web): Compose Transform fields through function drops by @dunay2 in https://github.com/dunay2/dvt/pull/2824


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.8.0...v0.9.0

## 0.8.0 (2026-09-02)

## What's Changed
* docs(architecture): Adopt Substrait semantic reference and capability dictionary by @dunay2 in https://github.com/dunay2/dvt/pull/2644
* feat(vtx2): Pin Substrait profile and stable authoring sidecar by @dunay2 in https://github.com/dunay2/dvt/pull/2646
* fix(vtx1): Accept visual timestamptz casts by @dunay2 in https://github.com/dunay2/dvt/pull/2647
* feat(sub1): Add Substrait semantic capability catalog by @dunay2 in https://github.com/dunay2/dvt/pull/2649
* feat(web): Author one typed Substrait recipe from the DVT card by @dunay2 in https://github.com/dunay2/dvt/pull/2658
* fix(ci): Emit required CodeQL check for docs-only PRs by @dunay2 in https://github.com/dunay2/dvt/pull/2688
* docs(architecture): Reconcile current architecture with source and VTX2 pilot by @dunay2 in https://github.com/dunay2/dvt/pull/2687
* docs(architecture): Integrate source-first architecture problem register by @dunay2 in https://github.com/dunay2/dvt/pull/2692
* docs(planner): Add source-first architecture study and PLN1 delivery plan by @dunay2 in https://github.com/dunay2/dvt/pull/2694
* feat(web): Project typed Substrait pilot to PostgreSQL by @dunay2 in https://github.com/dunay2/dvt/pull/2659
* docs(traceability): Reconcile source-first governance and remove obsolete R6 pack by @dunay2 in https://github.com/dunay2/dvt/pull/2693
* docs(adr): Record ADR-0065 archive compression proposal by @dunay2 in https://github.com/dunay2/dvt/pull/2479
* test(web): Prove dbt test Workbench reload roundtrip by @dunay2 in https://github.com/dunay2/dvt/pull/2733
* test(api): Centralize architecture intent and trim redundant negative proof by @dunay2 in https://github.com/dunay2/dvt/pull/2734
* fix(planner): Restore Planning DB operational integrity by @dunay2 in https://github.com/dunay2/dvt/pull/2750
* fix(docs): Decouple Git inventory refresh from Planning DB imports by @dunay2 in https://github.com/dunay2/dvt/pull/2751
* fix(ci): Build worker runtime dependencies before dev stack by @dunay2 in https://github.com/dunay2/dvt/pull/2747
* feat(web): Derive Preview SQL from Substrait recipe by @dunay2 in https://github.com/dunay2/dvt/pull/2709
* feat(web): Compose first typed Substrait inner join card by @dunay2 in https://github.com/dunay2/dvt/pull/2686
* feat(web): Add Substrait INNER JOIN field selection by @dunay2 in https://github.com/dunay2/dvt/pull/2752
* feat(web): Add Substrait grouping and row count by @dunay2 in https://github.com/dunay2/dvt/pull/2753
* feat(web): Add Substrait row-number window by @dunay2 in https://github.com/dunay2/dvt/pull/2754
* feat(web): Add Substrait union-all composition by @dunay2 in https://github.com/dunay2/dvt/pull/2755
* feat(web): Compose Substrait grouping and window by @dunay2 in https://github.com/dunay2/dvt/pull/2756
* feat(web): Edit Substrait union fields by @dunay2 in https://github.com/dunay2/dvt/pull/2757
* feat(web): Group and rank Substrait unions by @dunay2 in https://github.com/dunay2/dvt/pull/2758
* feat(web): Group and rank Substrait joins by @dunay2 in https://github.com/dunay2/dvt/pull/2760
* fix(web): Preserve connected Transform field provenance by @dunay2 in https://github.com/dunay2/dvt/pull/2774
* feat(web): Append sources to Substrait joins by @dunay2 in https://github.com/dunay2/dvt/pull/2775
* feat(web): Project N-input Preview SQL by @dunay2 in https://github.com/dunay2/dvt/pull/2776
* feat(web): Trace N-input Substrait join lineage by @dunay2 in https://github.com/dunay2/dvt/pull/2777
* feat(web): Compose N-input Substrait field operations by @dunay2 in https://github.com/dunay2/dvt/pull/2778
* fix(web): Project semantic node health borders by @dunay2 in https://github.com/dunay2/dvt/pull/2779
* feat(web): Show native Transform truth from canonical Substrait by @dunay2 in https://github.com/dunay2/dvt/pull/2782
* fix(web): Restore Transform semantic inspection and compact cards by @dunay2 in https://github.com/dunay2/dvt/pull/2785
* perf(ci): Speed up staged ESLint without weakening validation by @dunay2 in https://github.com/dunay2/dvt/pull/2787
* fix(web): Remove redundant Model labels from model cards by @dunay2 in https://github.com/dunay2/dvt/pull/2790
* fix(web): Converge DBT model card and inspector behavior by @dunay2 in https://github.com/dunay2/dvt/pull/2795
* fix(web): Keep inspector column metadata visible by @dunay2 in https://github.com/dunay2/dvt/pull/2797
* feat(web): Collapse column metadata into disclosure rows by @dunay2 in https://github.com/dunay2/dvt/pull/2799
* feat(web): Present Transform columns as stackable output pieces by @dunay2 in https://github.com/dunay2/dvt/pull/2801
* feat(web): Offer compatible functions from Transform columns by @dunay2 in https://github.com/dunay2/dvt/pull/2802
* feat(web): Add canonical Canvas field and algebraic composition by @dunay2 in https://github.com/dunay2/dvt/pull/2805
* fix(web): Keep inactive Transform columns spatially stable by @dunay2 in https://github.com/dunay2/dvt/pull/2806
* fix(web): Address Transform output stability review by @dunay2 in https://github.com/dunay2/dvt/pull/2807
* fix(docs): Include new Git documents without DB import by @dunay2 in https://github.com/dunay2/dvt/pull/2809
* fix(planner): Remove ignored environment input by @dunay2 in https://github.com/dunay2/dvt/pull/2696
* chore(ci): Bump the codeql group across 1 directory with 2 updates by @dependabot[bot] in https://github.com/dunay2/dvt/pull/2627
* test(ci): Validate action pins without version literals by @dunay2 in https://github.com/dunay2/dvt/pull/2816
* test(web): Align Transform architecture invariants by @dunay2 in https://github.com/dunay2/dvt/pull/2817
* test(web): Wait for project explorer focus restoration by @dunay2 in https://github.com/dunay2/dvt/pull/2818
* chore(deps): Bump the temporal group across 1 directory with 5 updates by @dependabot[bot] in https://github.com/dunay2/dvt/pull/2629


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.7.1...v0.8.0

## 0.7.1 (2026-08-22)

## What's Changed
* fix(api): Bind dbt analysis identity to semantic evidence by @dunay2 in https://github.com/dunay2/dvt/pull/2610


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.7.0...v0.7.1

## 0.7.0 (2026-08-22)

## What's Changed
* test(web): Prove Canvas graph search and filtering by @dunay2 in https://github.com/dunay2/dvt/pull/2222
* feat(contracts): Admit bounded object-file Postgres step by @dunay2 in https://github.com/dunay2/dvt/pull/2224
* feat(temporal): Execute object-file PostgreSQL loads by @dunay2 in https://github.com/dunay2/dvt/pull/2225
* feat(web): Prove the public HET1 object-file DBT route by @dunay2 in https://github.com/dunay2/dvt/pull/2227
* feat(web): Prove the public HET2 REST artifact DBT route by @dunay2 in https://github.com/dunay2/dvt/pull/2226
* feat(web): Complete localized Canvas workbench UX by @dunay2 in https://github.com/dunay2/dvt/pull/2248
* fix(web): Localize Canvas operational drawer by @dunay2 in https://github.com/dunay2/dvt/pull/2250
* docs: Project repository map from Git and Planning DB by @dunay2 in https://github.com/dunay2/dvt/pull/2150
* feat(ci): Cut Planning DB over to current schema by @dunay2 in https://github.com/dunay2/dvt/pull/2252
* test(temporal): Make cancellation integration deterministic by @dunay2 in https://github.com/dunay2/dvt/pull/2276
* feat(contracts): Harden connected-source product truth by @dunay2 in https://github.com/dunay2/dvt/pull/2258
* refactor(web): Harden Canvas Node Workbench interaction by @dunay2 in https://github.com/dunay2/dvt/pull/2266
* refactor(web): Converge Canvas node interaction on Properties by @dunay2 in https://github.com/dunay2/dvt/pull/2278
* fix(web): Complete Canvas node Properties live proof by @dunay2 in https://github.com/dunay2/dvt/pull/2287
* feat(docs): Publish DB-first documentation on demand by @dunay2 in https://github.com/dunay2/dvt/pull/2288
* feat(docs): Generate the Component Map from Planning DB by @dunay2 in https://github.com/dunay2/dvt/pull/2289
* feat(docs): Generate feature traceability from Planning DB by @dunay2 in https://github.com/dunay2/dvt/pull/2290
* feat(docs): Generate System Delivery Status from DB facts by @dunay2 in https://github.com/dunay2/dvt/pull/2292
* feat(docs): Enforce DB-owned documentation lifecycle by @dunay2 in https://github.com/dunay2/dvt/pull/2294
* docs(docs): Harden active provider documentation truth by @dunay2 in https://github.com/dunay2/dvt/pull/2295
* refactor(api): Retire compiled API governance by @dunay2 in https://github.com/dunay2/dvt/pull/2296
* fix(api): Require explicit route operational dependencies by @dunay2 in https://github.com/dunay2/dvt/pull/2297
* feat(ci): Classify API production reachability by @dunay2 in https://github.com/dunay2/dvt/pull/2298
* refactor(api): Disposition inert API implementations by @dunay2 in https://github.com/dunay2/dvt/pull/2299
* feat(docs): Enforce DB-first document evidence authority by @dunay2 in https://github.com/dunay2/dvt/pull/2300
* fix(web): Localize and unclip Source Import by @dunay2 in https://github.com/dunay2/dvt/pull/2304
* fix(web): Keep Source Import actions visible by @dunay2 in https://github.com/dunay2/dvt/pull/2305
* feat(web): Complete Node Properties authoring roundtrip by @dunay2 in https://github.com/dunay2/dvt/pull/2307
* refactor(web): Converge Canvas contextual interaction surfaces by @dunay2 in https://github.com/dunay2/dvt/pull/2311
* fix(planner): Retire removed Canvas primitive authority by @dunay2 in https://github.com/dunay2/dvt/pull/2315
* feat(planner): Add governed source content refresh rail by @dunay2 in https://github.com/dunay2/dvt/pull/2316
* ci(ci): Remove inert PR work and implicit docs publication by @dunay2 in https://github.com/dunay2/dvt/pull/2314
* fix(web): Remove redundant Node Properties code chrome by @dunay2 in https://github.com/dunay2/dvt/pull/2320
* fix(web): Remove redundant General section chrome by @dunay2 in https://github.com/dunay2/dvt/pull/2322
* fix(ci): Route heavyweight validation by affected product scope by @dunay2 in https://github.com/dunay2/dvt/pull/2323
* refactor(api): Converge stored plan authority by @dunay2 in https://github.com/dunay2/dvt/pull/2324
* refactor(api): Collapse plan lifecycle rail by @dunay2 in https://github.com/dunay2/dvt/pull/2325
* refactor(api): Collapse run lifecycle to canonical rails by @dunay2 in https://github.com/dunay2/dvt/pull/2326
* refactor(api): Converge project workspace and graph authority by @dunay2 in https://github.com/dunay2/dvt/pull/2334
* fix(web): Align DVT properties with executable consumers by @dunay2 in https://github.com/dunay2/dvt/pull/2336
* fix(ci): Keep local project onboarding grant-governed by @dunay2 in https://github.com/dunay2/dvt/pull/2337
* fix(ci): Recognize explicit Test command rails by @dunay2 in https://github.com/dunay2/dvt/pull/2339
* feat(ci): Add architecture responsibility retirement rail by @dunay2 in https://github.com/dunay2/dvt/pull/2342
* fix(ci): Align responsibility lifecycle with component state by @dunay2 in https://github.com/dunay2/dvt/pull/2344
* fix(ci): Admit responsibility retirement audit rows by @dunay2 in https://github.com/dunay2/dvt/pull/2345
* fix(ci): Measure Planning DB snapshots semantically by @dunay2 in https://github.com/dunay2/dvt/pull/2347
* fix(web): Simplify organization selection in project onboarding by @dunay2 in https://github.com/dunay2/dvt/pull/2349
* feat(web): Add active project creation flow by @dunay2 in https://github.com/dunay2/dvt/pull/2356
* fix(web): Clarify and standardize project creation by @dunay2 in https://github.com/dunay2/dvt/pull/2358
* fix(web): Consolidate Canvas properties into one contextual window by @dunay2 in https://github.com/dunay2/dvt/pull/2361
* fix(web): Compact successful connection-test feedback by @dunay2 in https://github.com/dunay2/dvt/pull/2363
* fix(web): Make Canvas node tags actionable by @dunay2 in https://github.com/dunay2/dvt/pull/2365
* feat(web): Allow renaming governed warehouse connections by @dunay2 in https://github.com/dunay2/dvt/pull/2368
* feat(adapters): Bind SQL-first execution to governed PostgreSQL connections by @dunay2 in https://github.com/dunay2/dvt/pull/2340
* fix(web): Anchor Source Import connection feedback by @dunay2 in https://github.com/dunay2/dvt/pull/2370
* fix(web): Explain duplicate warehouse connection creation by @dunay2 in https://github.com/dunay2/dvt/pull/2372
* fix(web): Explain invalid warehouse credential references by @dunay2 in https://github.com/dunay2/dvt/pull/2376
* fix(web): Show imported table names on Canvas cards by @dunay2 in https://github.com/dunay2/dvt/pull/2378
* feat(web): Show governed source identity on table title by @dunay2 in https://github.com/dunay2/dvt/pull/2380
* fix(web): Remove execution toggle from node cards by @dunay2 in https://github.com/dunay2/dvt/pull/2388
* fix(web): Separate Impact Highlight from execution selection by @dunay2 in https://github.com/dunay2/dvt/pull/2390
* test(web): Restore CanvasShell QueryClient test authority by @dunay2 in https://github.com/dunay2/dvt/pull/2393
* fix(web): Bound Canvas card columns to five rows by @dunay2 in https://github.com/dunay2/dvt/pull/2394
* fix(web): Open backing files from Canvas cards by @dunay2 in https://github.com/dunay2/dvt/pull/2396
* feat(web): Bind imported dbt sources to governed connections by @dunay2 in https://github.com/dunay2/dvt/pull/2398
* fix(api): Emit dbt source metadata through config by @dunay2 in https://github.com/dunay2/dvt/pull/2402
* feat(web): Embed node code in Properties by @dunay2 in https://github.com/dunay2/dvt/pull/2405
* feat(contracts): Add visual transform recipe authority by @dunay2 in https://github.com/dunay2/dvt/pull/2406
* feat(web): Add governed column lineage mappings by @dunay2 in https://github.com/dunay2/dvt/pull/2407
* fix(ci): Stop evidence from triggering executable self-tests by @dunay2 in https://github.com/dunay2/dvt/pull/2409
* feat(web): Open bounded source samples from Canvas nodes by @dunay2 in https://github.com/dunay2/dvt/pull/2418
* fix(web): Stabilize expanded node anchors and Raven icons by @dunay2 in https://github.com/dunay2/dvt/pull/2413
* fix(web): Localize node operational summaries by @dunay2 in https://github.com/dunay2/dvt/pull/2416
* feat(web): Compile visual recipes for Preview by @dunay2 in https://github.com/dunay2/dvt/pull/2419
* fix(web): Map columns when confirming stage links by @dunay2 in https://github.com/dunay2/dvt/pull/2414
* fix(web): Compact Source Import table selection by @dunay2 in https://github.com/dunay2/dvt/pull/2421
* fix(web): Localize Runs workbench tokens by @dunay2 in https://github.com/dunay2/dvt/pull/2423
* feat(web): Organize run details into semantic tabs by @dunay2 in https://github.com/dunay2/dvt/pull/2425
* fix(temporal): Preserve terminal events during native cancellation by @dunay2 in https://github.com/dunay2/dvt/pull/2427
* fix(web): Render generated node SQL with shared Monaco by @dunay2 in https://github.com/dunay2/dvt/pull/2428
* fix(web): Localize the complete execution preview modal by @dunay2 in https://github.com/dunay2/dvt/pull/2430
* fix(web): Use grab cursors for Canvas connectors by @dunay2 in https://github.com/dunay2/dvt/pull/2432
* fix(web): Use provider-neutral Canvas connection labels by @dunay2 in https://github.com/dunay2/dvt/pull/2434
* fix(web): Keep renamed source title consistent by @dunay2 in https://github.com/dunay2/dvt/pull/2436
* fix(web): Keep imported source identity read-only by @dunay2 in https://github.com/dunay2/dvt/pull/2438
* fix(web): Keep source sample values inside a readable grid by @dunay2 in https://github.com/dunay2/dvt/pull/2440
* fix(web): Describe recovery as running the plan again by @dunay2 in https://github.com/dunay2/dvt/pull/2442
* fix(web): Project current run status on Canvas node cards by @dunay2 in https://github.com/dunay2/dvt/pull/2444
* feat(web): Show bounded materialized result rows by @dunay2 in https://github.com/dunay2/dvt/pull/2446
* feat(web): Show current sink schema and results by @dunay2 in https://github.com/dunay2/dvt/pull/2448
* fix(api): Reconcile source YAML after node removal by @dunay2 in https://github.com/dunay2/dvt/pull/2449
* test(web): Run selected closure proofs without Docker by @dunay2 in https://github.com/dunay2/dvt/pull/2450
* fix(web): Resolve DBT node files inside the active project root by @dunay2 in https://github.com/dunay2/dvt/pull/2452
* fix(api): Project DBT sources through the canonical graph boundary by @dunay2 in https://github.com/dunay2/dvt/pull/2453
* fix(web): Restore the Canvas graph handler boundary by @dunay2 in https://github.com/dunay2/dvt/pull/2455
* fix(web): Stabilize large Canvas graph layout by @dunay2 in https://github.com/dunay2/dvt/pull/2457
* feat(api): Bind DBT targets to governed connections by @dunay2 in https://github.com/dunay2/dvt/pull/2456
* fix(web): Restore persisted sink result truth by @dunay2 in https://github.com/dunay2/dvt/pull/2458
* feat(web): Edit visual recipes in node properties by @dunay2 in https://github.com/dunay2/dvt/pull/2459
* feat(web): Convert visual transforms to SQL authority by @dunay2 in https://github.com/dunay2/dvt/pull/2460
* fix(web): Hide invalid SQL lineage controls by @dunay2 in https://github.com/dunay2/dvt/pull/2461
* feat(api): Validate PostgreSQL transform SQL readiness by @dunay2 in https://github.com/dunay2/dvt/pull/2462
* fix(web): Preserve converted SQL column lineage by @dunay2 in https://github.com/dunay2/dvt/pull/2463
* fix(web): Persist edge removal through graph lifecycle by @dunay2 in https://github.com/dunay2/dvt/pull/2464
* fix(web): Simplify source browser density by @dunay2 in https://github.com/dunay2/dvt/pull/2465
* fix(web): Collapse source schemas on demand by @dunay2 in https://github.com/dunay2/dvt/pull/2466
* fix(web): Centralize Canvas connection admission by @dunay2 in https://github.com/dunay2/dvt/pull/2467
* fix(web): Localize connection rejection feedback by @dunay2 in https://github.com/dunay2/dvt/pull/2468
* test(web): Cover the complete DVT connection matrix by @dunay2 in https://github.com/dunay2/dvt/pull/2469
* test(web): Cover the complete dbt connection matrix by @dunay2 in https://github.com/dunay2/dvt/pull/2470
* test(web): Prove the heterogeneous bridge through Canvas by @dunay2 in https://github.com/dunay2/dvt/pull/2471
* test(web): Prove persisted edges across reload and inspector by @dunay2 in https://github.com/dunay2/dvt/pull/2472
* fix(web): Project persisted Canvas edges into Preview by @dunay2 in https://github.com/dunay2/dvt/pull/2475
* test(web): Prove removed edges stay absent after reload by @dunay2 in https://github.com/dunay2/dvt/pull/2476
* test(web): Prove upstream column reprojection after reconnect by @dunay2 in https://github.com/dunay2/dvt/pull/2480
* test(web): Prove rejected edges stop at Canvas boundaries by @dunay2 in https://github.com/dunay2/dvt/pull/2481
* fix(web): Retire the unsupported Cost graph bridge by @dunay2 in https://github.com/dunay2/dvt/pull/2482
* fix(web): Retire the unsupported dbt to DVT bridge by @dunay2 in https://github.com/dunay2/dvt/pull/2483
* fix(web): Retire the unsupported DVT to dbt bridge by @dunay2 in https://github.com/dunay2/dvt/pull/2485
* test(web): Prove Object-file runtime isolation by @dunay2 in https://github.com/dunay2/dvt/pull/2503
* fix(web): Limit dbt manual authoring catalog by @dunay2 in https://github.com/dunay2/dvt/pull/2520
* fix(web): Localize HTTP JSON authoring fields by @dunay2 in https://github.com/dunay2/dvt/pull/2522
* fix(web): Explain Object-file size limits by @dunay2 in https://github.com/dunay2/dvt/pull/2526
* fix(web): Explain HTTP expected-size limits by @dunay2 in https://github.com/dunay2/dvt/pull/2528
* fix(web): Complete whole-byte validation copy by @dunay2 in https://github.com/dunay2/dvt/pull/2530
* fix(web): Complete HTTP timeout validation copy by @dunay2 in https://github.com/dunay2/dvt/pull/2534
* fix(web): Bind artifact authoring to workspace scope by @dunay2 in https://github.com/dunay2/dvt/pull/2536
* test(web): Prove plugin authoring field parity by @dunay2 in https://github.com/dunay2/dvt/pull/2541
* fix(web): Reuse Monaco for dbt model SQL by @dunay2 in https://github.com/dunay2/dvt/pull/2543
* test(web): Align Workbench DBT SQL tests with Monaco by @dunay2 in https://github.com/dunay2/dvt/pull/2545
* feat(api): Compile Graph Draft DBT models before Preview by @dunay2 in https://github.com/dunay2/dvt/pull/2547
* fix(web): Bind DBT test columns to connected targets by @dunay2 in https://github.com/dunay2/dvt/pull/2549
* fix(web): Project canonical DBT tests in Workbench by @dunay2 in https://github.com/dunay2/dvt/pull/2551
* fix(web): Keep workbench property columns readable by @dunay2 in https://github.com/dunay2/dvt/pull/2554
* fix(web): Simplify SQL transform properties by @dunay2 in https://github.com/dunay2/dvt/pull/2558
* fix(web): Make Canvas dependency direction legible by @dunay2 in https://github.com/dunay2/dvt/pull/2556
* refactor(planner): Retire tracked Planning DB snapshot by @dunay2 in https://github.com/dunay2/dvt/pull/2560
* fix(docs): Exclude generated planning pages from docs manifest by @dunay2 in https://github.com/dunay2/dvt/pull/2562
* fix(web): Keep DBT Preview stable after source import by @dunay2 in https://github.com/dunay2/dvt/pull/2564
* fix(web): Keep Canvas interaction and column facts legible by @dunay2 in https://github.com/dunay2/dvt/pull/2566
* fix(web): Keep REST health signal at right edge by @dunay2 in https://github.com/dunay2/dvt/pull/2577
* fix(web): Generate explicit DBT model columns by @dunay2 in https://github.com/dunay2/dvt/pull/2584
* fix(web): Project DBT model-to-snapshot column lineage by @dunay2 in https://github.com/dunay2/dvt/pull/2592
* refactor(planner): Retire obsolete planner contracts workspace by @dunay2 in https://github.com/dunay2/dvt/pull/2593
* refactor(web): Retire Canvas legacy route intent by @dunay2 in https://github.com/dunay2/dvt/pull/2601
* test(web): Harden Monaco authority boundaries by @dunay2 in https://github.com/dunay2/dvt/pull/2602
* fix(web): Restore HET plugin authoring proof by @dunay2 in https://github.com/dunay2/dvt/pull/2604
* feat(deps): Establish crypto primitive authority by @dunay2 in https://github.com/dunay2/dvt/pull/2605
* refactor(deps): Retire Cut 1 crypto duplicates by @dunay2 in https://github.com/dunay2/dvt/pull/2606
* refactor(deps): Retire duplicate command identity mechanics by @dunay2 in https://github.com/dunay2/dvt/pull/2607
* refactor(ci): Retire duplicate tooling crypto mechanics by @dunay2 in https://github.com/dunay2/dvt/pull/2608


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.6.0...v0.7.0

## 0.6.0 (2026-08-04)

## What's Changed
* fix(dbt): Publish graph workspace artifacts atomically by @dunay2 in https://github.com/dunay2/dvt/pull/2040
* fix(ci): Recover canonical Planning DB state by @dunay2 in https://github.com/dunay2/dvt/pull/2109
* feat(ci): Project Planning DB status to GitHub by @dunay2 in https://github.com/dunay2/dvt/pull/2110
* fix(web): Normalize generated template SQL terminators by @dunay2 in https://github.com/dunay2/dvt/pull/2111
* refactor(ci): Retire duplicate local planning authority by @dunay2 in https://github.com/dunay2/dvt/pull/2112
* fix(web): Enforce canonical DBT authoring authority by @dunay2 in https://github.com/dunay2/dvt/pull/2113
* feat(contracts): Define canonical plan admission findings by @dunay2 in https://github.com/dunay2/dvt/pull/2114
* test(web): Align canvas draft tests with canonical authority by @dunay2 in https://github.com/dunay2/dvt/pull/2115
* feat(contracts): Publish typed plan preview outcomes by @dunay2 in https://github.com/dunay2/dvt/pull/2116
* feat(web): Map preview outcomes into Canvas readiness by @dunay2 in https://github.com/dunay2/dvt/pull/2117
* feat(web): Render typed Plan Preview rejection outcomes by @dunay2 in https://github.com/dunay2/dvt/pull/2118
* test(web): Prove typed Plan Preview outcomes end to end by @dunay2 in https://github.com/dunay2/dvt/pull/2119
* feat(api): Add server-authoritative selected DBT analysis by @dunay2 in https://github.com/dunay2/dvt/pull/2120
* feat(api): Apply lossless DBT dependency patches by @dunay2 in https://github.com/dunay2/dvt/pull/2121
* feat(web): Replace peer Canvas routes with contextual surfaces by @dunay2 in https://github.com/dunay2/dvt/pull/2122
* feat(web): Define canonical RunEventFeed state model by @dunay2 in https://github.com/dunay2/dvt/pull/2123
* feat(web): Share incremental run event feed by @dunay2 in https://github.com/dunay2/dvt/pull/2124
* feat(web): Add recoverable run event feed semantics by @dunay2 in https://github.com/dunay2/dvt/pull/2125
* feat(web): Share RunEventFeed health across Console and Runs by @dunay2 in https://github.com/dunay2/dvt/pull/2126
* test(web): Prove recoverable RunEventFeed evidence by @dunay2 in https://github.com/dunay2/dvt/pull/2127
* feat(planner): Expose execution decisions in Plan Preview by @dunay2 in https://github.com/dunay2/dvt/pull/2128
* fix(web): Contain active plugin failures by @dunay2 in https://github.com/dunay2/dvt/pull/2129
* feat(web): Reconcile plugin catalog runtime states by @dunay2 in https://github.com/dunay2/dvt/pull/2130
* feat(web): Emit privacy-safe frontend operability telemetry by @dunay2 in https://github.com/dunay2/dvt/pull/2131
* feat(web): Close critical shell and Canvas keyboard focus gaps by @dunay2 in https://github.com/dunay2/dvt/pull/2132
* perf(web): Protect critical Canvas operations at 1,000 nodes by @dunay2 in https://github.com/dunay2/dvt/pull/2133
* fix(web): Keep Canvas render rail active by @dunay2 in https://github.com/dunay2/dvt/pull/2134
* docs(docs): Reconcile active MVP repository truth by @dunay2 in https://github.com/dunay2/dvt/pull/2142
* feat(api): Add authoritative run cancellation and recovery by @dunay2 in https://github.com/dunay2/dvt/pull/2151
* feat(temporal): Resolve DBT credentials at runtime by @dunay2 in https://github.com/dunay2/dvt/pull/2172
* feat(adapters): Export protected StartRun traces by @dunay2 in https://github.com/dunay2/dvt/pull/2175
* feat(ci): Prove supported runtime recovery by @dunay2 in https://github.com/dunay2/dvt/pull/2198
* refactor(web): Remove exhausted data-source strategy by @dunay2 in https://github.com/dunay2/dvt/pull/2199
* refactor(web): Converge startup readiness state by @dunay2 in https://github.com/dunay2/dvt/pull/2200
* refactor(web): Remove exhausted source import capability state by @dunay2 in https://github.com/dunay2/dvt/pull/2202
* refactor(web): Converge workspace plugin catalog composition ownership by @dunay2 in https://github.com/dunay2/dvt/pull/2204
* refactor(web): Remove exhausted frontend query declarations by @dunay2 in https://github.com/dunay2/dvt/pull/2206
* refactor(web): Converge runtime capability query ownership by @dunay2 in https://github.com/dunay2/dvt/pull/2208
* refactor(web): Remove exhausted plugin registry facades by @dunay2 in https://github.com/dunay2/dvt/pull/2210
* refactor(web): Remove exhausted dynamic plugin lifecycle by @dunay2 in https://github.com/dunay2/dvt/pull/2212
* refactor(web): Remove exhausted transformation connection guard shell by @dunay2 in https://github.com/dunay2/dvt/pull/2214
* feat(web): Define Canvas graph search contract by @dunay2 in https://github.com/dunay2/dvt/pull/2215
* feat(web): Implement deterministic Canvas graph search by @dunay2 in https://github.com/dunay2/dvt/pull/2216
* feat(web): Add Canvas graph search keyboard control by @dunay2 in https://github.com/dunay2/dvt/pull/2217
* feat(web): Highlight Canvas graph search results by @dunay2 in https://github.com/dunay2/dvt/pull/2218
* feat(web): Focus active Canvas graph search results by @dunay2 in https://github.com/dunay2/dvt/pull/2219
* feat(web): Add composable Canvas graph filters by @dunay2 in https://github.com/dunay2/dvt/pull/2220
* test(web): Align Canvas chrome expectation with graph filter by @dunay2 in https://github.com/dunay2/dvt/pull/2221


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.5.3...v0.6.0

## 0.5.3 (2026-07-21)

## What's Changed
* fix(api): Unify run operational truth by @dunay2 in https://github.com/dunay2/dvt/pull/2035


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.5.2...v0.5.3

## 0.5.2 (2026-07-21)

## What's Changed
* chore(ci): Bump actions/checkout from 7.0.0 to 7.0.1 by @dependabot[bot] in https://github.com/dunay2/dvt/pull/2021
* chore(deps-dev): Bump the linting group across 1 directory with 3 updates by @dependabot[bot] in https://github.com/dunay2/dvt/pull/2015
* chore(ci): Bump actions/setup-python from 6.3.0 to 7.0.0 by @dependabot[bot] in https://github.com/dunay2/dvt/pull/2004
* chore(ci): Update setup-node consumers atomically by @dunay2 in https://github.com/dunay2/dvt/pull/2024
* fix(web): Stabilize Canvas viewport presentation tests by @dunay2 in https://github.com/dunay2/dvt/pull/2026
* fix(web): Align Canvas viewport architecture guard by @dunay2 in https://github.com/dunay2/dvt/pull/2027
* chore(deps): Bump @radix-ui/react-menubar from 1.1.16 to 1.1.21 by @dependabot[bot] in https://github.com/dunay2/dvt/pull/2010
* chore(deps): Bump @radix-ui/react-navigation-menu from 1.2.5 to 1.2.19 by @dependabot[bot] in https://github.com/dunay2/dvt/pull/2011
* chore(deps): Bump the temporal group across 1 directory with 5 updates by @dependabot[bot] in https://github.com/dunay2/dvt/pull/2008
* fix(web): Preserve pending reconciliation receipt truth by @dunay2 in https://github.com/dunay2/dvt/pull/2030


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.5.1...v0.5.2

## 0.5.1 (2026-07-21)

## What's Changed
* fix(ci): Allow product pull requests through release integrity by @dunay2 in https://github.com/dunay2/dvt/pull/2016
* fix(ci): Generate valid Dependabot pull request titles by @dunay2 in https://github.com/dunay2/dvt/pull/2019
* chore(ci): Update CodeQL actions atomically by @dunay2 in https://github.com/dunay2/dvt/pull/2022


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.5.0...v0.5.1

## 0.5.0 (2026-07-20)

## What's Changed
* feat(web): Add explicit DBT execution selection recovery by @dunay2 in https://github.com/dunay2/dvt/pull/1983
* feat(web): Complete DBT YAML description roundtrip by @dunay2 in https://github.com/dunay2/dvt/pull/1988
* fix(web): Complete canvas node authoring truth by @dunay2 in https://github.com/dunay2/dvt/pull/1991
* fix(web): Preserve DBT code reconciliation truth by @dunay2 in https://github.com/dunay2/dvt/pull/1993
* fix(web): Harden DBT code persistence reconciliation by @dunay2 in https://github.com/dunay2/dvt/pull/1996
* ci(ci): Enforce trusted release candidate integrity by @dunay2 in https://github.com/dunay2/dvt/pull/2002


**Full Changelog**: https://github.com/dunay2/dvt/compare/v0.4.0...v0.5.0

## [0.4.0](https://github.com/dunay2/dvt/compare/v0.3.0...v0.4.0) (2026-07-17)


### Features

* **docs:** Project DBT round-trip capability truth ([0ea95e7](https://github.com/dunay2/dvt/commit/0ea95e7dbbb628520fc826d8ecbdc7fdba14bdcf))


### Bug Fixes

* **ci:** Classify DBT capability status commands ([49f72c8](https://github.com/dunay2/dvt/commit/49f72c8b04b363a74344c3c4c0c1c6d064a89033))
* **ci:** Harden DBT capability truth validation ([0cfca91](https://github.com/dunay2/dvt/commit/0cfca914f6a0197a6fe4eb90efa83df9a044fcb9))
* **ci:** Run DBT capability truth in CI ([6ed0acf](https://github.com/dunay2/dvt/commit/6ed0acffa49a1f3bb6052c185ca4970081829ec6))
* **ci:** Validate DBT capability drift after governance import ([56c275a](https://github.com/dunay2/dvt/commit/56c275af5c2d8707334e60407b5b8138ddb873df))
* **ci:** Validate ignored DBT capability artifacts in CI ([f707515](https://github.com/dunay2/dvt/commit/f70751564d787681e6caddc646e8d7d1178f9cf7))
* **docs:** Align DBT mechanization symbol contract ([dddeb9e](https://github.com/dunay2/dvt/commit/dddeb9e9b55c68e0db1e10866d43098a8126cdca))
* **docs:** Complete DBT capability mechanization evidence ([82e2c16](https://github.com/dunay2/dvt/commit/82e2c16ebc44739e0a3a27c4305834039d03eb13))
* **docs:** Move DBT mechanization authority to proposal ([e1c9bcf](https://github.com/dunay2/dvt/commit/e1c9bcf1e2382421340dceda92426c812268a998))
* **docs:** Record DBT capability observability maturity ([d49b141](https://github.com/dunay2/dvt/commit/d49b1419e9d4f5a486d6d9b34b58ac0a0f655d95))
* **docs:** Register DBT capability set contract ([a8d1769](https://github.com/dunay2/dvt/commit/a8d176935f0543ae2869c81776da97d55b9cc671))
* **docs:** Validate DBT evidence in shallow clones ([d11eea9](https://github.com/dunay2/dvt/commit/d11eea9102e079c0f14c93a94e4dba7573ae6bfa))

## [0.3.0](https://github.com/dunay2/dvt/compare/v0.2.0...v0.3.0) (2026-07-17)


### Features

* **api:** Add atomic workspace file batch mutations ([0ddff61](https://github.com/dunay2/dvt/commit/0ddff61b8ecb251070f3abaee2918ccc38c4a8aa))
* **api:** Add dbt project file graph projection ([46cb693](https://github.com/dunay2/dvt/commit/46cb6930765e3c94ab58288c90dd01453f1daa9c))
* **api:** Add governed dbt project import runtime ([c9cf532](https://github.com/dunay2/dvt/commit/c9cf5327fa35f40a2c29422b1d0d363c76da6a1b))
* **api:** Add server dbt project graph query ([33d9789](https://github.com/dunay2/dvt/commit/33d978913f3c59d16ba77d31402d955f7a6ecc2e))
* **api:** Admit dbt seed files through workspace rails ([cbdf2f0](https://github.com/dunay2/dvt/commit/cbdf2f0e5163471f2403c2dfa1a91c7ed3fe8097))
* **api:** Build revision-bound DBT project bundles ([5e9cf52](https://github.com/dunay2/dvt/commit/5e9cf522fcea7e9d94e623f4beeb175dabc03565))
* **api:** Complete crash-safe DBT project import ([6c61486](https://github.com/dunay2/dvt/commit/6c61486ae5a577ad0b3c6d968caea8498ed3ffcd))
* **api:** Enforce workspace file revision CAS ([e3718e8](https://github.com/dunay2/dvt/commit/e3718e8113d12228bc9c6a1c02a979681b57c2c3))
* **api:** Expose workspace file content revisions ([b779e81](https://github.com/dunay2/dvt/commit/b779e817f14886fd4c8228a6ccb6f04415e77cd8))
* **api:** Govern live source object discovery ([f5cef0b](https://github.com/dunay2/dvt/commit/f5cef0b1ad2647eb8bf4916066f9d9a94fb59d43))
* **api:** Implement live provider-neutral source discovery ([97426d4](https://github.com/dunay2/dvt/commit/97426d4b76520f7108f79cff57f5ec4ce8ef8059))
* **api:** Make source import authority-aware ([6c4596d](https://github.com/dunay2/dvt/commit/6c4596dbd20c7287952a669405979493ce12820a))
* **api:** Model source objects and scoped workspace storage ([5c68842](https://github.com/dunay2/dvt/commit/5c68842be6a74ccf71144b8ec27797c8918b312c))
* **api:** Persist canvas authoring authority ([27c644b](https://github.com/dunay2/dvt/commit/27c644bd411a6f7e3c9e270ad2ecad8d0927f95d))
* **api:** Resolve DBT preview from server authority ([c0ff133](https://github.com/dunay2/dvt/commit/c0ff1338f8e5fc5bd412856f0852328757aa8540))
* **api:** Resolve server-owned DBT execution targets ([39c1d6c](https://github.com/dunay2/dvt/commit/39c1d6c6cfa32f23fed4a02703ec3f9763634a0b))
* **contracts:** Add dbt file projection contracts ([91ecfb3](https://github.com/dunay2/dvt/commit/91ecfb356dd6527721520223cbec07535c37770c))
* **contracts:** Add provider-neutral source import contracts ([6ed3b41](https://github.com/dunay2/dvt/commit/6ed3b41f16d31c0cccd0ccb9833848a03510a19d))
* **contracts:** Bind preview provenance to authoritative inputs ([66280c7](https://github.com/dunay2/dvt/commit/66280c7fad90a726354b73677682c9d665b335b1))
* **contracts:** Define dbt project import contracts ([395841e](https://github.com/dunay2/dvt/commit/395841e56c297d0e6fa3a879a5109c3fee03afdd))
* **planner:** Complete file-backed DBT preview and run ([f65d187](https://github.com/dunay2/dvt/commit/f65d187319db03651c000e7907f4ddb8f3b0ea17))
* **planner:** Model file-authoritative DBT execution phase four ([d61eada](https://github.com/dunay2/dvt/commit/d61eadabb5dc1130628edf854a034673e13535b5))
* **web:** Add dbt file graph projection boundary ([363b053](https://github.com/dunay2/dvt/commit/363b05358f2bc617f8d8f4bec6d260ef6ff83fc2))
* **web:** Bind DBT file previews to project revisions ([2a33508](https://github.com/dunay2/dvt/commit/2a3350894137253476f0d7e0dbf2ac7a954accb5))
* **web:** Complete DBT project file projection phase two ([2894552](https://github.com/dunay2/dvt/commit/2894552f66ae5405edb0593679e785fa495d2998))
* **web:** Complete protected DBT project import flow ([0aaa6fd](https://github.com/dunay2/dvt/commit/0aaa6fd02fb0a72cde4d448fc0b73728e78de23b))
* **web:** Complete SourceObject Canvas workflow ([508422c](https://github.com/dunay2/dvt/commit/508422cf0398e0f05af2797113bb28e49632255e))
* **web:** Compose dbt project graph query port ([9bb0d52](https://github.com/dunay2/dvt/commit/9bb0d52102e850c2f79a0366fbd81c13fee71972))
* **web:** Enable file-backed DBT preview and run ([9fdb1fe](https://github.com/dunay2/dvt/commit/9fdb1fe12e352a9b4a2b6c5da2d47001569f6d1b))
* **web:** Expose file-backed preview provenance ([b316055](https://github.com/dunay2/dvt/commit/b316055a0b3119dda61a4d691d7225e8f0c260b0))
* **web:** Govern dbt file projection composition seams ([879e568](https://github.com/dunay2/dvt/commit/879e568fa6ac63917052fdee91ddcf30ce3fa892))
* **web:** Govern SourceObject catalog semantics ([17de741](https://github.com/dunay2/dvt/commit/17de741b457945af62ad3aa0c622098e9e2d81eb))
* **web:** Hard cut source import to SourceObject catalog ([3fead14](https://github.com/dunay2/dvt/commit/3fead14f95edec30c8dfcdb911b0a126f6b9059c))
* **web:** Integrate Code working-tree synchronization ([476fd11](https://github.com/dunay2/dvt/commit/476fd112537f2f49492793dad6d4b40dd7c0dd19))
* **web:** Model Code working-tree synchronization ([862d976](https://github.com/dunay2/dvt/commit/862d97643fe7c2c185cb8b67a91c76003b571cb1))
* **web:** Model dbt file projection Web components ([2aa74a7](https://github.com/dunay2/dvt/commit/2aa74a7bcd4d7bcaa75159fcafe497bfa3e31398))
* **web:** Present Code working-tree status ([f6f4154](https://github.com/dunay2/dvt/commit/f6f41541a25fa295e39511fdfef491605ececeb9))
* **web:** Present governed metric evidence consistently ([4dd60eb](https://github.com/dunay2/dvt/commit/4dd60eb9935d3ca6237587100621c90197f2d16a))
* **web:** Project file-authoritative dbt graphs in Canvas ([2bbfc66](https://github.com/dunay2/dvt/commit/2bbfc66c82b9cf456804e732c8ea8386db3b901e))
* **web:** Project source metric evidence into graph cards ([e8313c0](https://github.com/dunay2/dvt/commit/e8313c0c07fb827e3644d08a6717509f7b49be04))
* **web:** Scope Code to file-backed dbt projects ([97f4fba](https://github.com/dunay2/dvt/commit/97f4fbaa03f95e0403c85d1df6cea63721a6725c))
* **web:** Support inspectable read-only Canvas surfaces ([732d7db](https://github.com/dunay2/dvt/commit/732d7db2e5ef4f7c4b2750a24fb162fccbffa674))
* **web:** Synchronize Code edits with the working tree ([3512bff](https://github.com/dunay2/dvt/commit/3512bffd4911ec5061288d74b3dfcd417001c8d7))
* **web:** Synchronize Code edits with workspace files ([fe812d4](https://github.com/dunay2/dvt/commit/fe812d47a10a3ae399a9e5f8b3b1326729376f19))


### Bug Fixes

* **api:** Align dbt bundle rail evidence ([095831b](https://github.com/dunay2/dvt/commit/095831ba31b179ad7966ca688af88c5d1c51a93d))
* **api:** Align Phase 4 composition ownership tests ([802d92d](https://github.com/dunay2/dvt/commit/802d92de6c0de14078815fe804e71f4df7351a44))
* **api:** Analyze dbt projects from stable snapshots ([bad0d92](https://github.com/dunay2/dvt/commit/bad0d9232e68019fdade2ee3e7938a5cd754fc06))
* **api:** Classify dbt analyzer boundary failures ([1ee129a](https://github.com/dunay2/dvt/commit/1ee129a0b96b47fcbd94c6f68251848715d5d858))
* **api:** Complete mutation component semantics ([ef54a20](https://github.com/dunay2/dvt/commit/ef54a2010915dc23dfd776613f4bf1f8cd8554f0))
* **api:** Enforce CAS before unchanged file saves ([15c45d0](https://github.com/dunay2/dvt/commit/15c45d06b1496722a01432588c7224497896385b))
* **api:** Enforce exclusive Canvas authoring authority ([7067c5d](https://github.com/dunay2/dvt/commit/7067c5d4ad00f271ed2e212627426db6090d894c))
* **api:** Exclude dbt runtime artifacts from source revisions ([234a5ec](https://github.com/dunay2/dvt/commit/234a5ec1596a95031067ecba537c6510ab69a7dd))
* **api:** Exclude profiles from dbt runtime bundles ([522044c](https://github.com/dunay2/dvt/commit/522044c44ed7bbf9894416c4ce8230b5d2b9bc79))
* **api:** Expose dbt projection coverage and traversal limits ([bc2015f](https://github.com/dunay2/dvt/commit/bc2015fe834e3160773839f6193569517af8cedd))
* **api:** Harden dbt analyzer isolation and determinism ([42f0282](https://github.com/dunay2/dvt/commit/42f0282a29b76278a320f7b6781fd1b2d6979e5d))
* **api:** Harden dbt file projection authority ([90b1732](https://github.com/dunay2/dvt/commit/90b17328793e6d194fe56a0e31ae74a0dc27634e))
* **api:** Harden dbt import retries and path partitioning ([94e4745](https://github.com/dunay2/dvt/commit/94e4745cdb3b49db5785f459a5bdbceba8df8dbc))
* **api:** Hash source identifiers only on real collisions ([d78946c](https://github.com/dunay2/dvt/commit/d78946c65fe55c3725cc6f68b92b2d69505babe7))
* **api:** Isolate workspace files by authorized scope ([d3fadd9](https://github.com/dunay2/dvt/commit/d3fadd90aade118423450b13f50bc9e55035a419))
* **api:** Migrate workspace metadata to canonical storage ([fd57abb](https://github.com/dunay2/dvt/commit/fd57abbf6f5b693272adee69d7daa98c2d11da0b))
* **api:** Preserve dbt dependencies during isolated analysis ([091a33f](https://github.com/dunay2/dvt/commit/091a33f41fbbd4edd3e15412c65c30c769e3412d))
* **api:** Preserve source import retries after file publication ([ae90a87](https://github.com/dunay2/dvt/commit/ae90a871f840e98e844935e743bdb1b842835b58))
* **api:** Preserve Windows runtime discovery for dbt analysis ([13b4f11](https://github.com/dunay2/dvt/commit/13b4f111a2ae781bafc971b0c36c090f03bd561c))
* **api:** Rate limit workspace graph draft routes ([3bfd337](https://github.com/dunay2/dvt/commit/3bfd3371c66424120ad6519d5527c775f63fa4bb))
* **api:** Redact dbt diagnostics and bound project inputs ([3d86eef](https://github.com/dunay2/dvt/commit/3d86eef4a8ad4e5e319c901463da10c6ee8c4471))
* **api:** Reject dbt runs with workspace profiles ([92e8026](https://github.com/dunay2/dvt/commit/92e8026dde70e80b2aac8150e8afb1be873a73d8))
* **api:** Reject drive-relative dbt project paths ([ad2f5f3](https://github.com/dunay2/dvt/commit/ad2f5f3cdce864d60a8c08a08c7f5980557718e3))
* **api:** Reject untrusted dbt run context references ([990f9a0](https://github.com/dunay2/dvt/commit/990f9a020636707385e9d6ddf43b35956322b631))
* **api:** Reject workspace dbt profiles before dispatch ([d9ab37c](https://github.com/dunay2/dvt/commit/d9ab37cf751c100b699fa15701a369ebe9540d2a))
* **api:** Replay completed dbt project imports ([d2fb6d8](https://github.com/dunay2/dvt/commit/d2fb6d8971607a1ae0da76030603b82eb4e01e3c))
* **api:** Serialize DBT project imports per canvas ([a86f09c](https://github.com/dunay2/dvt/commit/a86f09c625b4707eec2211ccd337bcaaa6062281))
* **api:** Use canonical mutation component status ([a2444c2](https://github.com/dunay2/dvt/commit/a2444c2183902f492993d5fd0de6abb9fba7561a))
* **api:** Verify source import replay postconditions ([23d80c5](https://github.com/dunay2/dvt/commit/23d80c5fb7cfae8fcc5456536ad7b8167c6677d1))
* **ci:** Aggregate feature mechanization rails by feature ([556f7ac](https://github.com/dunay2/dvt/commit/556f7aced71958ccc849f47911157b1c14cba931))
* **ci:** Align architecture command scope vocabulary ([d846a36](https://github.com/dunay2/dvt/commit/d846a36122001f399a5fd5608e3eece2908d52f6))
* **ci:** Allow newer shared Planning DB migrations ([cb21aad](https://github.com/dunay2/dvt/commit/cb21aad5855004180d3f167156a48befbb26b301))
* **ci:** Avoid logging workspace storage paths ([243d608](https://github.com/dunay2/dvt/commit/243d6083118e926cff7b8ccb4c77538525947b1d))
* **ci:** Bind live DBT execution to server profile ([16158b6](https://github.com/dunay2/dvt/commit/16158b625c934f69e8c09b0b99e7773bb2b8e28c))
* **ci:** Bound live proof connection startup ([dfef2c8](https://github.com/dunay2/dvt/commit/dfef2c819c34a0c928fc0eb82187e2b362b8dd97))
* **ci:** Create proof connections through protected rail ([7e1d0cb](https://github.com/dunay2/dvt/commit/7e1d0cbd517368c09417f2b0a4e70e4cec302c77))
* **ci:** Discover the live DBT executable before startup ([e995d5b](https://github.com/dunay2/dvt/commit/e995d5b3a46f0f47b1ae757e9ba09ec26fdc458b))
* **ci:** Enable dbt in selected closure proof ([c222487](https://github.com/dunay2/dvt/commit/c222487ed92ab32bf76fe4cca95dbc118119089d))
* **ci:** Enforce Planning DB migration ordinal uniqueness ([7340da3](https://github.com/dunay2/dvt/commit/7340da32c42d817932f5f1d8744ce9130a1a9b24))
* **ci:** Exclude test files from rail implementation evidence ([174ad4f](https://github.com/dunay2/dvt/commit/174ad4f0bacf1cc8681780ae3aa64d533db4f9e0))
* **ci:** Isolate live proof execution target ([2c98981](https://github.com/dunay2/dvt/commit/2c98981c815ac593f39aea965f32d78a7b896219))
* **ci:** Keep live proof on its generated dbt profile ([6ccea48](https://github.com/dunay2/dvt/commit/6ccea485647b7f704b552a3a3d3c7dd72fdf51ea))
* **ci:** Make graph draft rail migration independent of import order ([a3f8e5a](https://github.com/dunay2/dvt/commit/a3f8e5a2bfaa6eb473c98269522f661811f9208c))
* **ci:** Normalize feature manifest evidence ([b0ae503](https://github.com/dunay2/dvt/commit/b0ae50329ea6a92819a6ed82a39ed2032e49af41))
* **ci:** Preserve applied Planning DB migration identities ([96b634a](https://github.com/dunay2/dvt/commit/96b634acc8c0e9af0bb2942b6910ce34d399a23d))
* **ci:** Reconcile production rail evidence ([0312ac8](https://github.com/dunay2/dvt/commit/0312ac802c273a58014d51efad799a138f3e9f2a))
* **ci:** Reject cross-ordinal migration renames ([1d89b9e](https://github.com/dunay2/dvt/commit/1d89b9e2ac6aa6947aa9a248764f8f7681df23b4))
* **ci:** Reject deleted trailing Planning DB migrations ([d0269d5](https://github.com/dunay2/dvt/commit/d0269d527d7742f72818584321e001eacc4734db))
* **ci:** Resolve web changed tests from repository root ([648165f](https://github.com/dunay2/dvt/commit/648165f4b5923ac58d2a328a79fd36d863956d4b))
* **ci:** Restore ADR traceability coverage ([594d996](https://github.com/dunay2/dvt/commit/594d9964e3604d1d5a4f92f06f92fb9bdc41bf5a))
* **ci:** Restrict live proof to one spec ([b451ac1](https://github.com/dunay2/dvt/commit/b451ac11bf57f0facb42d332c1e51919e1b0884a))
* **ci:** Serialize shared Planning DB migrations ([caef0cb](https://github.com/dunay2/dvt/commit/caef0cb2d0e2d28dfe6b8919c3b17a1b590bf2fc))
* **ci:** Start source import proof API directly ([723cae0](https://github.com/dunay2/dvt/commit/723cae0d4a6244451794e0b5994f4432a746ae08))
* **ci:** Use canonical PR title validator ([3227da1](https://github.com/dunay2/dvt/commit/3227da1efda0d76239db7c0a2a0a0cd2f8a6b6b2))
* **contracts:** Add dbt authority traceability headers ([dd10e73](https://github.com/dunay2/dvt/commit/dd10e73d3e6b1bdda7927292c53bb0a450a14113))
* **contracts:** Add dbt import traceability baseline ([37f8c4b](https://github.com/dunay2/dvt/commit/37f8c4b665e80235b3406d9cd28a4dc1ae9ede7c))
* **docs:** Close dbt projection component integrity ([e7708e8](https://github.com/dunay2/dvt/commit/e7708e88dffed281b3fbce3bf375de0d55c0c55a))
* **docs:** Declare phase three import mechanization ([555367c](https://github.com/dunay2/dvt/commit/555367c92e9dd8ebd6929d6d2ee75392862bbe15))
* **docs:** Reconcile dbt projection feature surfaces ([86b004d](https://github.com/dunay2/dvt/commit/86b004d1844c3f7d60454d1a7930bc93f103bb15))
* **docs:** Reconcile dbt projection symbols ([590620d](https://github.com/dunay2/dvt/commit/590620df5323bdf1f3ab99d9b122e012d0ebe9c7))
* **docs:** Reconcile Phase 4 feature state ([c5c4ffd](https://github.com/dunay2/dvt/commit/c5c4ffddd48fffdeb5026a3d2ca6c4bce875fd17))
* **docs:** Remove phantom phase three web evidence ([57f1830](https://github.com/dunay2/dvt/commit/57f18308b55634ae3631ce61ffd9286b978dc8f3))
* **web:** Align source import client with authority-aware V2 ([af561b4](https://github.com/dunay2/dvt/commit/af561b42dec5a2d3a95846dc5699dfcd26062382))
* **web:** Avoid duplicate graph node health popovers ([5d82412](https://github.com/dunay2/dvt/commit/5d82412eb83d93c5f1b8984771421ef054dec83e))
* **web:** Bootstrap retired Code route redirects ([0c3a5d9](https://github.com/dunay2/dvt/commit/0c3a5d9d5715025fb92dcf31f3f6cd22fe955116))
* **web:** Declare node workbench feature symbols ([f077f73](https://github.com/dunay2/dvt/commit/f077f73a2cdd87c08af3ffad4d1e94d1043060f9))
* **web:** Derive file-backed DBT plans from project analysis ([9546ccc](https://github.com/dunay2/dvt/commit/9546cccf04bb5461fb9bca77ba4ee9587d0d7bed))
* **web:** Keep file Canvas selection presentation-local ([2fc454e](https://github.com/dunay2/dvt/commit/2fc454ef8599f794f65af2a263ffa86c8e6e3f01))
* **web:** Keep read-only workbenches factual ([6d9f626](https://github.com/dunay2/dvt/commit/6d9f62613258cf39aea23d0da347a62f7c9f385b))
* **web:** Lay out file-backed dbt graphs deterministically ([d5f92e7](https://github.com/dunay2/dvt/commit/d5f92e768ff07823d368d97d10e2e2bfdf63fa48))
* **web:** Make DBT selection intent atomic ([d393b39](https://github.com/dunay2/dvt/commit/d393b39e193265033f9e06cc36fc1f5ea4e25537))
* **web:** Make node workbench draggable and ordered ([a61ae1c](https://github.com/dunay2/dvt/commit/a61ae1c015ee662a2ed7b77f6958600ae4ad3a7d))
* **web:** Make source catalog controls reliably operable ([4fa2af4](https://github.com/dunay2/dvt/commit/4fa2af410e4257eae2d53720de08090c25b12e33))
* **web:** Normalize dbt manifest paths for Code ([87e7e52](https://github.com/dunay2/dvt/commit/87e7e52e9a5cfb18038e44140ce585c7cab13c83))
* **web:** Preserve DBT execution selection intent ([0b544cd](https://github.com/dunay2/dvt/commit/0b544cd2a773e515a962d5d95a13b8a302a4a404))
* **web:** Preserve DBT import identity during typing ([e3fa92a](https://github.com/dunay2/dvt/commit/e3fa92a28d1e5ec1f15cdc4ff43fb0d9cbab33eb))
* **web:** Preserve DBT selection intent through reconciliation ([15fa9a6](https://github.com/dunay2/dvt/commit/15fa9a6b2327260ab46e72429058d1ab91b25303))
* **web:** Preserve graph height beside contextual workbenches ([18d43dd](https://github.com/dunay2/dvt/commit/18d43dd2cf318d905634512e7934c037c88b6237))
* **web:** Preserve graph node byte-level health details ([c7e6106](https://github.com/dunay2/dvt/commit/c7e6106195e09a1a155f9305ea25fffb7e69d790))
* **web:** Preserve hidden DBT lifecycle intent ([1c57115](https://github.com/dunay2/dvt/commit/1c57115ba1296fdee3d14749d070d20b8decf14e))
* **web:** Prevent DBT Preview scope widening ([a10df55](https://github.com/dunay2/dvt/commit/a10df556dccca1a40b66a8e22ff9450652b25e0f))
* **web:** Reject mismatched dbt graph authorities ([1faabb5](https://github.com/dunay2/dvt/commit/1faabb52a8c3a30533c234379366e3b0005e8673))
* **web:** Stabilize file-backed execution selection ([1676c15](https://github.com/dunay2/dvt/commit/1676c15ca34b259d81e14ac6c32444cbe1117f95))
* **web:** Stabilize graph metric interactions ([43edb97](https://github.com/dunay2/dvt/commit/43edb975f03fc1e4ea0926e669319b6448621a8e))
* **web:** Stabilize graph node health metrics ([5ab8bd5](https://github.com/dunay2/dvt/commit/5ab8bd52656208eaf233f2eaec406b09b5fb448c))
* **web:** Stabilize selection reconciliation contract ([e430e39](https://github.com/dunay2/dvt/commit/e430e39f4975bfbd47bba3c24b3a7b9df7affef6))
* **web:** Subdue configured Canvas grid colors ([090416e](https://github.com/dunay2/dvt/commit/090416e6c3af3925034ee24cf58a5cd78e5cc7ff))
* **web:** Unify source metric evidence presentation ([8b5cc5f](https://github.com/dunay2/dvt/commit/8b5cc5f8f4af1d12d657b00743da11fe3ff9cdc2))

## [0.2.0](https://github.com/dunay2/dvt/compare/v0.1.0...v0.2.0) (2026-07-09)


### Features

* **docs:** Add Canvas component registry drift guard ([71da820](https://github.com/dunay2/dvt/commit/71da8206955f40bb4dee468c2c1d60708e6c598b))
* **docs:** Add Canvas CQ rail drift guard ([#1752](https://github.com/dunay2/dvt/issues/1752)) ([bc54ab4](https://github.com/dunay2/dvt/commit/bc54ab4dc7efb8ad4be4922ed87f994fac904f76))
* **docs:** Add Canvas UX DB traceability backlog query ([ed82191](https://github.com/dunay2/dvt/commit/ed821911eb5f4618e042682a40a019149a0a00d2))
* **docs:** Add DB-first frontend component overlay ([8ad5856](https://github.com/dunay2/dvt/commit/8ad58561571434e493eb7e3e43cbdd7f055cf4ed))
* **docs:** Add DB-first frontend component overlay ([5631bf6](https://github.com/dunay2/dvt/commit/5631bf69264e544ed60a06ff7af032e216ee5fe9))
* **docs:** Classify Canvas visual palette tokens ([571289c](https://github.com/dunay2/dvt/commit/571289cb42b47889db25004f7a4a01197a72a412))
* **docs:** Focus Canvas registry drift on UI surfaces ([df026cd](https://github.com/dunay2/dvt/commit/df026cd3f4f984098429faac6d540dfef7b8b5e5))
* **docs:** Normalize Canvas CQ rail vocabulary ([#1753](https://github.com/dunay2/dvt/issues/1753)) ([5bc1cbd](https://github.com/dunay2/dvt/commit/5bc1cbd5488c73fd3be8de888e6d0526260ffd9f))
* **docs:** Persist Canvas UX acceptance catalog in Planning DB ([#1751](https://github.com/dunay2/dvt/issues/1751)) ([e7c778f](https://github.com/dunay2/dvt/commit/e7c778f426ae365d498637bf82743263566a2945))
* **docs:** Persist Canvas UX specification records in DB ([0064348](https://github.com/dunay2/dvt/commit/006434847f7a5e9280d425c4d9cd19b0d89fdd03))
* **docs:** Reconcile Canvas component ownership backlog ([62fb57f](https://github.com/dunay2/dvt/commit/62fb57feece74357b4d08ab877134abd0d8e59a8))
* **web:** Add Canvas node floating toolbar ([bf91307](https://github.com/dunay2/dvt/commit/bf91307934dd0722b4ee3c8fea5a185f4e6578d7))
* **web:** Add Canvas node floating toolbar ([7cc288c](https://github.com/dunay2/dvt/commit/7cc288c79f6c30aeabe516daf706f3aa18cab398))
* **web:** Add compact Canvas run status to top bar ([48fb70c](https://github.com/dunay2/dvt/commit/48fb70c7727317f26aa4e95e08cf11d99f196f78))
* **web:** Add compact Canvas run status to top bar ([ee3e9c1](https://github.com/dunay2/dvt/commit/ee3e9c17ede67a48ff861757473cc6644ea30df9))
* **web:** Add DB-first Canvas context menu catalog ([de76c88](https://github.com/dunay2/dvt/commit/de76c887d7bd67bb7f22c0d80f90ed0519bf6753))
* **web:** Add DVT transform column selection ([567d965](https://github.com/dunay2/dvt/commit/567d9653566e1c25a2ff82aee6eb0f84043dbebb))
* **web:** Add DVT transform column selection ([7d954d1](https://github.com/dunay2/dvt/commit/7d954d1d46f69524e78bc8be9123187699b40327))
* **web:** Add governed source import connection creation ([82ebbba](https://github.com/dunay2/dvt/commit/82ebbba2d91aa6f9ba4fe676c50e4ac7139af8dc))
* **web:** Add governed source import connection creation ([ac1e229](https://github.com/dunay2/dvt/commit/ac1e229a264158c70ade6115ff5a434d739f3be6))
* **web:** Add graph node health popover ([6705ec1](https://github.com/dunay2/dvt/commit/6705ec1061d6e0506f62d952ed16110b91d48cff))
* **web:** Add model execution graph node metrics ([84821f5](https://github.com/dunay2/dvt/commit/84821f5e8a8235c665548e6f000d02ce73ae189e))
* **web:** Add model execution graph node metrics ([b6deefb](https://github.com/dunay2/dvt/commit/b6deefba90d47261385829956054b4c14afdbfe9))
* **web:** Add node-card play affordance ([67a6d8b](https://github.com/dunay2/dvt/commit/67a6d8be80033b14ac258ccaba7f1afc99e6af31))
* **web:** Add node-card play affordance ([b9d7e5e](https://github.com/dunay2/dvt/commit/b9d7e5efd53577201ee5ec4a9573304cfd2421c0))
* **web:** Add operational graph node card surface ([0d8bd13](https://github.com/dunay2/dvt/commit/0d8bd139dbbd25cd5ce475fa8e6d1a489f7e6064))
* **web:** Add operational graph node card surface ([dab27cf](https://github.com/dunay2/dvt/commit/dab27cf21a07df29862a0d62fe8b9b145a193f4a))
* **web:** Add source health graph node metrics ([594278c](https://github.com/dunay2/dvt/commit/594278cf440ac2dd499e4cac380fc9eb0192bcdf))
* **web:** Add source health graph node metrics ([3b675bd](https://github.com/dunay2/dvt/commit/3b675bdbf921a6996cc2c1a4bd490cdbf082ec54))
* **web:** Add source import database category selection ([891f522](https://github.com/dunay2/dvt/commit/891f52200078b3b9857c8b715f3fee4c97d69f54))
* **web:** Add source import database category selection ([9c0f836](https://github.com/dunay2/dvt/commit/9c0f836c8e8fb3141d93ca6d736cd550c82fde3f))
* **web:** Allow removing selected source imports ([11f36dc](https://github.com/dunay2/dvt/commit/11f36dc781605630f9d6ef575b2f9ba0104c4031))
* **web:** Capture DVT destination target metadata ([3689dda](https://github.com/dunay2/dvt/commit/3689dda980a762e1eaa75abcfa2de966254cb856))
* **web:** Capture DVT destination target metadata ([457d499](https://github.com/dunay2/dvt/commit/457d4991d84f863cc86104c53508f7a1abe7c020))
* **web:** Categorize source import catalog ([941411e](https://github.com/dunay2/dvt/commit/941411e35f803922e5cb8751f8c7bc19b173802e))
* **web:** Complete graph node title presentation ([0c120f0](https://github.com/dunay2/dvt/commit/0c120f063ca41e7048d8218035c5a83184abdd2a))
* **web:** Complete graph node title presentation ([363068e](https://github.com/dunay2/dvt/commit/363068e6d31b119b18ad0f95e5a4b0f5b0124ad9))
* **web:** Declare canvas port control tone selector ([14dc317](https://github.com/dunay2/dvt/commit/14dc317b035922a3c594e0f8f2ad5055c1583a62))
* **web:** Declare canvas port control tone selector ([ef40934](https://github.com/dunay2/dvt/commit/ef40934402301cd1151ef714d630a4bdd3d1520b))
* **web:** Enable canvas node freeze from toolbar ([2a1eed7](https://github.com/dunay2/dvt/commit/2a1eed7f505bcb40e4a2a1c63276e056f1b7c8c8))
* **web:** Enable canvas node freeze from toolbar ([74b9d27](https://github.com/dunay2/dvt/commit/74b9d278dd15497ec2b0d1a43547a8095e3bf65d))
* **web:** Expose source column constraints ([d8c9e2f](https://github.com/dunay2/dvt/commit/d8c9e2f0f50bee0c72d39a02a69041f603ff3442))
* **web:** Expose source column constraints ([171625c](https://github.com/dunay2/dvt/commit/171625c64a82f03ab702e38fb0d6c251f8b3552c))
* **web:** Extract graph node card presentation leaves ([a4d65f8](https://github.com/dunay2/dvt/commit/a4d65f81698238826950d12a9e2580198c046882))
* **web:** Improve canvas node port affordances ([ee979e2](https://github.com/dunay2/dvt/commit/ee979e2c047db132439bc88d8bbc6598ad46f4b0))
* **web:** Improve source import catalog flow ([3a3e017](https://github.com/dunay2/dvt/commit/3a3e0173c659afa843ecab518810dbfdd109697c))
* **web:** Move graph node actions copy into read model ([56d0d57](https://github.com/dunay2/dvt/commit/56d0d57280e7137d3e8d39f7e9589c748bc0d811))
* **web:** Move graph node actions copy into read model ([91742f7](https://github.com/dunay2/dvt/commit/91742f7282e9312d02097079b34e0b7e3c807582))
* **web:** Preserve Canvas node workbench source metadata ([385a9d2](https://github.com/dunay2/dvt/commit/385a9d221a27666cf12333daff5ba366c206edbd))
* **web:** Preserve Canvas node workbench source metadata ([565d702](https://github.com/dunay2/dvt/commit/565d70272f24ff50ca2ab5d758c5532534024b47))
* **web:** Project graph node tag accent tones ([78ff080](https://github.com/dunay2/dvt/commit/78ff0805f8ede40426e8a376708511132a5cd3ff))
* **web:** Project graph node tag accent tones ([4ccfcf2](https://github.com/dunay2/dvt/commit/4ccfcf2ea1fc5f35a502e6b9004b5d406344ef2c))
* **web:** Propagate warehouse source byte-size metadata ([6006201](https://github.com/dunay2/dvt/commit/6006201045af6bde7a0224a6559d94fbc9725889))
* **web:** Propagate warehouse source byte-size metadata ([4c26977](https://github.com/dunay2/dvt/commit/4c26977e388e06c8281883bab8e163fe3fbe0698))
* **web:** Reconcile graph health popover ownership ([3ce35b7](https://github.com/dunay2/dvt/commit/3ce35b7b22cccda114cdc5c9dd5f8cace5d6217d))
* **web:** Reconcile graph health popover ownership ([dda70da](https://github.com/dunay2/dvt/commit/dda70da430f57c045a2c878eb91fb68e3cff3bbf))
* **web:** Render graph node operational metric icons ([76f0b3c](https://github.com/dunay2/dvt/commit/76f0b3c879265130c5cf8aaf3018ddbd0734c2d5))
* **web:** Render graph node operational metric icons ([9d6b3e4](https://github.com/dunay2/dvt/commit/9d6b3e4d775f114fb3d217b374f0c5c2ec1eebfa))
* **web:** Search warehouse sources from canvas ([81ff275](https://github.com/dunay2/dvt/commit/81ff275d0dcdd8e2c7afd0ba1a1340e23b044e6a))
* **web:** Separate source import inspection from selection ([95ef527](https://github.com/dunay2/dvt/commit/95ef527ec96c5511b57d6583a74a49b90e54cc70))
* **web:** Show dbt test semantics in node workbench ([70463f5](https://github.com/dunay2/dvt/commit/70463f5a15ed9f8928a72ce8ab6b5ca8f66e3a04))
* **web:** Show dbt test semantics in node workbench ([3be9609](https://github.com/dunay2/dvt/commit/3be96095b66611cb1d60e9c60b4850282e974905))
* **web:** Test source import connections ([8647c38](https://github.com/dunay2/dvt/commit/8647c38376dc9eb2c415766533ab5bccc9a99adc))
* **web:** Use warehouse connection identity in source cards ([e727dcc](https://github.com/dunay2/dvt/commit/e727dccbfcb6b2e09c288acc146aa137cb026fe2))
* **web:** Use warehouse connection identity in source cards ([7efd64b](https://github.com/dunay2/dvt/commit/7efd64ba5209551271715628db052a2a5d7a03a3))


### Bug Fixes

* **api:** Guard source import YAML rollback concurrency ([d1c052f](https://github.com/dunay2/dvt/commit/d1c052f49bb9e872c85388cb4220fce100c187b4))
* **api:** Populate Source Import Postgres metadata ([013a6da](https://github.com/dunay2/dvt/commit/013a6da4eb37b81dbbf4128b04502781470d1612))
* **api:** Populate Source Import Postgres metadata ([018e460](https://github.com/dunay2/dvt/commit/018e460ea40af63af512f7547dcf261561c66794))
* **api:** Preserve source import identity across collisions ([87a9eb4](https://github.com/dunay2/dvt/commit/87a9eb47e4bc643583b84ee6e344bd5613091e6b))
* **api:** Prevent partial source import graph commits ([fde9863](https://github.com/dunay2/dvt/commit/fde98634cc9cc4b4d1e1362bffc4d2ad2228cb89))
* **api:** Prevent partial source import graph commits ([2917d2f](https://github.com/dunay2/dvt/commit/2917d2f285c3b12acb68e9eb3263343ec329cb92))
* **api:** Reject impossible source import metadata ([840a536](https://github.com/dunay2/dvt/commit/840a536bca6d7f71987bc4d049f9252f34a49336))
* **api:** Reject impossible source import metadata ([02bd9b1](https://github.com/dunay2/dvt/commit/02bd9b1286f2611f20cb4fc49b22e785b8d5e716))
* **api:** Retire StartRun stub and normalize Source Import paths ([293a986](https://github.com/dunay2/dvt/commit/293a986a387ff0e07d927a934fecd7114756e42f))
* **api:** Retire StartRun stub and normalize Source Import paths ([e554e35](https://github.com/dunay2/dvt/commit/e554e35ef44a31cd5e657de221842e6aa55c1b07))
* **api:** Rollback source YAML on import draft conflicts ([eb67665](https://github.com/dunay2/dvt/commit/eb67665e9c9067541085a962970fd9eca5665f38))
* **api:** Rollback source YAML on import draft conflicts ([9d4ca63](https://github.com/dunay2/dvt/commit/9d4ca63ae976f32474a3d6ef85b7f601c543e6bc))
* **ci:** Classify canvas source import live proof runner ([4cab476](https://github.com/dunay2/dvt/commit/4cab4762c509b06795a3c20e7f6323bafff8a550))
* **ci:** Deduplicate source import component ownership ([cded0c2](https://github.com/dunay2/dvt/commit/cded0c21c2954a1f739c579f02ce1bae6c6de5c7))
* **ci:** Deduplicate source import component ownership ([d846bc4](https://github.com/dunay2/dvt/commit/d846bc448499544fd2e9a0a5377b05296e16ab83))
* **ci:** Map release please files to governance unit ([f088492](https://github.com/dunay2/dvt/commit/f088492016bc36c3fb141e25271af8b80e6a32d1))
* **ci:** Normalize command-query rail text filters ([c700013](https://github.com/dunay2/dvt/commit/c700013c4cc04e7e1e92f0c7eed58a819674ee59))
* **ci:** Normalize command-query rail text filters ([8a8d4f5](https://github.com/dunay2/dvt/commit/8a8d4f5bc4de9f66b3f3d92fa19b3038cf81e434))
* **ci:** Recalculate planning view progress from tasks ([3952362](https://github.com/dunay2/dvt/commit/3952362e1e6c1064afe62f645e7768bd039cf436))
* **ci:** Recalculate planning view progress from tasks ([783e25d](https://github.com/dunay2/dvt/commit/783e25d8bc6e93e5b3cdd2bc20d881352ae951bb))
* **ci:** Reconcile source import wizard ownership drift ([3764252](https://github.com/dunay2/dvt/commit/37642527a5ec387fbd4bd4d2ce62ec5d09780e5f))
* **ci:** Reconcile source import wizard ownership drift ([4b19487](https://github.com/dunay2/dvt/commit/4b194877281897a51a26cb3594fa765bf42fc0c0))
* **ci:** Register compact query filter symbols ([6ad80c4](https://github.com/dunay2/dvt/commit/6ad80c4ff056324810377a5d39b5df619a3bb307))
* **ci:** Retire phantom policy validation split components ([f14089f](https://github.com/dunay2/dvt/commit/f14089ffa3958f6c9085d359e6d49e832bd4374c))
* **ci:** Reuse prepush stamp across branch publish ([5498b16](https://github.com/dunay2/dvt/commit/5498b165a8fe9dfc1e51a8b502d335d101820dd3))
* **ci:** Reuse prepush stamp across branch publish ([ffad63a](https://github.com/dunay2/dvt/commit/ffad63a616a2c0377c7515b13947424a8ec21d06))
* **ci:** Show frontend component relational evidence count ([1d698d4](https://github.com/dunay2/dvt/commit/1d698d4f44e02296e754541ab3b8ceba33178898))
* **ci:** Show frontend component relational evidence count ([fecf41d](https://github.com/dunay2/dvt/commit/fecf41d60362fd8d21a8aa74ac3e8f27826faf23))
* **ci:** Stabilize release please and web architecture gate ([e23aa7f](https://github.com/dunay2/dvt/commit/e23aa7faf8cd804ad0411451080354c8b2f4c37f))
* **ci:** Stabilize release please and web architecture gate ([5c03e2e](https://github.com/dunay2/dvt/commit/5c03e2e8d19b384af03198c99562565e7d31eef3))
* **deps:** Override vulnerable Temporal protobuf dependency ([35bbbbf](https://github.com/dunay2/dvt/commit/35bbbbf14ed0c5adfd60afbaf666bd2a9fd381d6))
* **docs:** Canonicalize Canvas execution preview rail ([163c5c1](https://github.com/dunay2/dvt/commit/163c5c1857d675330c9e99ee7f687bab71a1750b))
* **docs:** Canonicalize Canvas execution preview rail ([63e9b36](https://github.com/dunay2/dvt/commit/63e9b362b1a14a7d73315c7fb03ba6a67e732ad4))
* **docs:** Complete canvas context menu rail manifest ([f4cb4f3](https://github.com/dunay2/dvt/commit/f4cb4f373dd094695a83989614c3fb563c85ed35))
* **docs:** Complete source import component family ownership ([c6c1016](https://github.com/dunay2/dvt/commit/c6c101605be89883676385bd83a87f5c753c7720))
* **docs:** Complete source import component family ownership ([5c33125](https://github.com/dunay2/dvt/commit/5c331251b3e057326b87b3f2377b02ccb7f0cc7b))
* **docs:** Deduplicate feature mechanization symbol rows ([16aba91](https://github.com/dunay2/dvt/commit/16aba91ca3fe604aa334664cb928cb0a4607932a))
* **docs:** Deduplicate feature mechanization symbol rows ([fc6705f](https://github.com/dunay2/dvt/commit/fc6705f336e767efac821bc163a28162bd3bdbe9))
* **docs:** Handle Canvas preview rail alias casing ([49a777d](https://github.com/dunay2/dvt/commit/49a777d770521c5be26f7779dfbca233151a2f06))
* **docs:** Honor Canvas drift query filters ([1ab8f60](https://github.com/dunay2/dvt/commit/1ab8f60ee24356b9df7f342f7590f6206c684dfe))
* **docs:** Honor Canvas drift query filters ([30b2da7](https://github.com/dunay2/dvt/commit/30b2da720b79737719af688aba7d533eb926071c))
* **docs:** Keep node properties tabs ownership import resistant ([d74bd87](https://github.com/dunay2/dvt/commit/d74bd8714433837249469d5f40d10904eeacc991))
* **docs:** Keep node properties tabs ownership import resistant ([09a2078](https://github.com/dunay2/dvt/commit/09a2078067307d289ab132762ce22f6a16f37bde))
* **docs:** Keep planned Canvas backlog out of maturity blockers ([9629db5](https://github.com/dunay2/dvt/commit/9629db5464d378b40b487a0fd1fb822590e6fee1))
* **docs:** Make SourceImportDialog component DB-first ([a53b977](https://github.com/dunay2/dvt/commit/a53b977375aa70115b97f4e77f49221ad0a85021))
* **docs:** Make SourceImportDialog component DB-first ([df0f50f](https://github.com/dunay2/dvt/commit/df0f50f04a63a653033c5141b22bc7cd76ec5b0a))
* **docs:** Model canvas context menu ownership in Planning DB ([c919d65](https://github.com/dunay2/dvt/commit/c919d65b414dd9722f273cce1be1717d2e309cfc))
* **docs:** Model canvas context menu ownership in Planning DB ([32be5fc](https://github.com/dunay2/dvt/commit/32be5fc9a950ebb047a4de6f959c5efc07e8dc01))
* **docs:** Move Source Import connection rail into Planning DB ([d1e840b](https://github.com/dunay2/dvt/commit/d1e840bcd20e37afb85dacabbf8a18d866adad16))
* **docs:** Move Source Import connection rail into Planning DB ([ea956dd](https://github.com/dunay2/dvt/commit/ea956dd4300f5ed54df0c208b13b517a656d0bb3))
* **docs:** Reconcile canvas context menu DB rails ([863f3a5](https://github.com/dunay2/dvt/commit/863f3a51624cef6cc1677f00d9bbef2803bd22f8))
* **docs:** Reconcile canvas source import host ownership ([f6e238f](https://github.com/dunay2/dvt/commit/f6e238f6bcc19c58ca6c0cf057804995cab0efc0))
* **docs:** Reconcile canvas source import host ownership ([37b4cd5](https://github.com/dunay2/dvt/commit/37b4cd520e51e2c06bf293633a98e5b5bdb31311))
* **docs:** Register node properties tabs ownership ([5377f41](https://github.com/dunay2/dvt/commit/5377f41d8bc54fe455130f8ab2ced3924894d23f))
* **docs:** Repoint dbt warehouse source review manifest ([889f7f5](https://github.com/dunay2/dvt/commit/889f7f50d2d2b7a08c4c14b19a87ec4c741d8501))
* **docs:** Retire duplicate Canvas context menu rails ([874d6b8](https://github.com/dunay2/dvt/commit/874d6b8f72b750d224e749aa2cd522c3f10bf83e))
* **docs:** Retire obsolete source import rail aliases ([804cab1](https://github.com/dunay2/dvt/commit/804cab1d6f9045061288fb083e3a2376f6093a3a))
* **docs:** Retire obsolete source import rail aliases ([6fc94b2](https://github.com/dunay2/dvt/commit/6fc94b2836efe4d78d7061c986f6faf725c5648c))
* **docs:** Roll up same-owner rail evidence ([ddaf43b](https://github.com/dunay2/dvt/commit/ddaf43b1d2a048892007e2776158eea69f204b78))
* **docs:** Roll up same-owner rail evidence ([d95349a](https://github.com/dunay2/dvt/commit/d95349adc48182aac07af7bd3b39b9e033bf911e))
* **docs:** Use effective frontend surface links ([3191763](https://github.com/dunay2/dvt/commit/3191763a1050eb473b0bb89184a47f7cc2998c07))
* **planner:** Reconcile stale Canvas source rail imports ([d017991](https://github.com/dunay2/dvt/commit/d0179917dc8a1f87f96127991d07eda9d7013bfa))
* **planner:** Repair Planning DB source drift rails ([6211bd1](https://github.com/dunay2/dvt/commit/6211bd1188917e7a7fb663ae60c26e6452e2e2cd))
* **web:** Add graph node card actions launcher ([625cb8e](https://github.com/dunay2/dvt/commit/625cb8e9a47c3ef5a547af5a0043510f9f5b904a))
* **web:** Add graph node card actions launcher ([47d1878](https://github.com/dunay2/dvt/commit/47d1878a81151a6769b302bbff42929cbbd1af3f))
* **web:** Add stable canvas node port handle ids ([ab9b7c6](https://github.com/dunay2/dvt/commit/ab9b7c6a4b048f33e9ff4c4bb59dc1952180372e))
* **web:** Add stable canvas node port handle ids ([428d511](https://github.com/dunay2/dvt/commit/428d511834648728f63a2d7b89f40f089d808871))
* **web:** Align Canvas drift guard with node shell ([6591bd9](https://github.com/dunay2/dvt/commit/6591bd9bf7061e3f5953bf7d1d0f03ac1239869e))
* **web:** Align Canvas node toolbar with card ([4c51edf](https://github.com/dunay2/dvt/commit/4c51edfeec2af703043368bf8e1ab431df5f1163))
* **web:** Align Canvas node toolbar with card ([bd076c4](https://github.com/dunay2/dvt/commit/bd076c430e74ec29a5be9c05448b88e133d53c48))
* **web:** Align Canvas preview route proof ([b10c618](https://github.com/dunay2/dvt/commit/b10c6184af0c4c89e6fd8c176e65df563268efde))
* **web:** Align Canvas preview route proof ([820a52b](https://github.com/dunay2/dvt/commit/820a52bb6ac568a46e320198f0033c50a3411771))
* **web:** Align English execution preview copy ([afaf944](https://github.com/dunay2/dvt/commit/afaf944e4308dace89720949d8d8942b72a12714))
* **web:** Align English execution preview copy ([08372ec](https://github.com/dunay2/dvt/commit/08372ec9d0d4f82c31ab3e7e1b47dfab1edaa2f3))
* **web:** Align source import docs with implemented rails ([25efcf9](https://github.com/dunay2/dvt/commit/25efcf90a00fac30a641200e3f23d3979c2eb144))
* **web:** Align source import docs with implemented rails ([3ba057f](https://github.com/dunay2/dvt/commit/3ba057ffa5a86a81175890f6eb2eed48bb609451))
* **web:** Align source import provider catalog with supported adapters ([ff11d0f](https://github.com/dunay2/dvt/commit/ff11d0f85c2f4731233aabea07f64b71f1172325))
* **web:** Align source import provider catalog with supported adapters ([87ef759](https://github.com/dunay2/dvt/commit/87ef759fcae8c859efa7f71caa62420e44b768e3))
* **web:** Align Spanish execution preview copy ([5a06d79](https://github.com/dunay2/dvt/commit/5a06d799826b5c65fcbd150658462d7402593386))
* **web:** Align Spanish execution preview copy ([579c5dc](https://github.com/dunay2/dvt/commit/579c5dcb92dcf5056f78cac449d31243d21864b6))
* **web:** Allow visible source ports in canvas edge authoring ([50e8e47](https://github.com/dunay2/dvt/commit/50e8e4773cc4630e96061dc15d16d6e537c5411d))
* **web:** Allow visible source ports in canvas edge authoring ([f212142](https://github.com/dunay2/dvt/commit/f212142cc83372f6dfa167bf60a41f3b5e935e6d))
* **web:** Allow warehouse sources to feed dbt transforms ([a55b13e](https://github.com/dunay2/dvt/commit/a55b13e7f1cb6ffc4d82af639a7f5a920b76ebcf))
* **web:** Allow warehouse sources to feed dbt transforms ([3483e43](https://github.com/dunay2/dvt/commit/3483e43d32ad490d9fb35424a7003a1d4f851ecb))
* **web:** Avoid bogus connected dbt test types ([f62c4a6](https://github.com/dunay2/dvt/commit/f62c4a635511a4c4c81a8750e4b2ff9922366e79))
* **web:** Clarify source import sink destination posture ([a88d909](https://github.com/dunay2/dvt/commit/a88d90939fb11d66fabb298d08cf923dc75eee93))
* **web:** Clarify source import sink destination posture ([b813559](https://github.com/dunay2/dvt/commit/b8135592b031284951dde5bb9aa1404319c89c82))
* **web:** Clarify source schema database context ([673fbd0](https://github.com/dunay2/dvt/commit/673fbd001c8bbc3f5e069490d888ae3a96b84531))
* **web:** Clear node toolbar when owner is removed ([245360a](https://github.com/dunay2/dvt/commit/245360a3a62f5e0ed1b51af3544c4b0f16c8e2ef))
* **web:** Clear optional DVT destination metadata ([5f34b4c](https://github.com/dunay2/dvt/commit/5f34b4cbe87b0eeb13c77ee3241f2c5184dd71a4))
* **web:** Close canvas node health popovers predictably ([23ef890](https://github.com/dunay2/dvt/commit/23ef8904bcb297367601bbd3e0e1f3174762aa6d))
* **web:** Close canvas node health popovers predictably ([a70ae49](https://github.com/dunay2/dvt/commit/a70ae494e32d1d0b2879b95a59c75706a15cfb39))
* **web:** Close Canvas review feedback before product work ([a2ee95b](https://github.com/dunay2/dvt/commit/a2ee95b1b77e2c1a60b6979fcf402c5af6e7dee8))
* **web:** Close Canvas review feedback before product work ([266a331](https://github.com/dunay2/dvt/commit/266a331a803afc1b136d9b732eb5de8ca1ae9689))
* **web:** Close visible Canvas UX gates ([6035a3a](https://github.com/dunay2/dvt/commit/6035a3a0dc70c7dad34ab8dd93b94c28a68df70b))
* **web:** Close visible Canvas UX gates ([49b9242](https://github.com/dunay2/dvt/commit/49b9242fb3a7fba9b358e2adc1971c64d13366c4))
* **web:** Complete Canvas policy feature manifest ([3ebdb76](https://github.com/dunay2/dvt/commit/3ebdb765cf813a4677ea4da58ee1b8d79a6e0d09))
* **web:** Complete graph node card maturity evidence ([036bb4a](https://github.com/dunay2/dvt/commit/036bb4a937a14ff7a5bb854d10d1b81fa746acdd))
* **web:** Constrain Canvas pointer echo suppression ([11ac0fd](https://github.com/dunay2/dvt/commit/11ac0fdd3308802621ec1308d3473c149beb0803))
* **web:** Constrain Canvas pointer echo suppression ([161485b](https://github.com/dunay2/dvt/commit/161485b4f72d68a9db3ee610bb6d7d3d5367faa8))
* **web:** Constrain source import connection adapters ([fd07220](https://github.com/dunay2/dvt/commit/fd07220b057746b2084a59ae8171d58eab1fda1d))
* **web:** Constrain source import connection adapters ([8599ad5](https://github.com/dunay2/dvt/commit/8599ad527efc84b37657f46353f7504e0edaa8d3))
* **web:** Consume Canvas context menu pointer echo ([b99f1b6](https://github.com/dunay2/dvt/commit/b99f1b661382613ab9720649e60ab6ada0ea7a4c))
* **web:** Consume Canvas context menu pointer echo ([ee13821](https://github.com/dunay2/dvt/commit/ee138211a070d1b683e1f4d01f7b947d4e0e81a1))
* **web:** Converge graph node card relation projection ([7635814](https://github.com/dunay2/dvt/commit/7635814c4ce75b2d0526b3e31ee35ac2009182bb))
* **web:** Converge graph node card relation projection ([693a7c7](https://github.com/dunay2/dvt/commit/693a7c7f5af1f4d0be98a2c0fca65504883722e0))
* **web:** Declare inspector token symbols ([22eaf90](https://github.com/dunay2/dvt/commit/22eaf90cf34873a0bd45cf868adfff2f10d40e0a))
* **web:** Dismiss node health popover outside canvas ([500fe33](https://github.com/dunay2/dvt/commit/500fe330fe2fc36710f20b85dff031a4a636ebac))
* **web:** Dismiss node health popover outside canvas ([b80924e](https://github.com/dunay2/dvt/commit/b80924eb3df1e552f3fc9cc0a3b5d44f634a1f1a))
* **web:** Expose drift-only source health metrics ([612d78d](https://github.com/dunay2/dvt/commit/612d78ddea2c0606cbdb98a2752b92edc6eec05a))
* **web:** Expose graph node card composition relations ([11cfd01](https://github.com/dunay2/dvt/commit/11cfd017cc01716d8b2e6419f7ef1577ea45b714))
* **web:** Expose graph node card view composition relations ([d9a8b0a](https://github.com/dunay2/dvt/commit/d9a8b0a35a1d21aca5f18b729f21d0544fec4eca))
* **web:** Expose graph node title presentation rail ([ae590d9](https://github.com/dunay2/dvt/commit/ae590d98c5e2bf509f7cbc1ba608e1738d574a61))
* **web:** Expose graph node title presentation rail ([43453f3](https://github.com/dunay2/dvt/commit/43453f30baff93ea0cfd45b8b7897352c018a66e))
* **web:** Expose source import live proof ownership in Planning DB ([7020f4f](https://github.com/dunay2/dvt/commit/7020f4f6f96b9d33eccea060494ed9d16d926d94))
* **web:** Expose source import live proof ownership in Planning DB ([2930438](https://github.com/dunay2/dvt/commit/29304388cffb8e63c595debbeb6b8d37b4e8a4c5))
* **web:** Expose source import table actions accessibly ([70e04a0](https://github.com/dunay2/dvt/commit/70e04a0a35370a1a8b6a56128da088349029fd2a))
* **web:** Expose source import table actions accessibly ([d3f9330](https://github.com/dunay2/dvt/commit/d3f9330daf66dd57ad0cbe3f3e7a2d12b4e74674))
* **web:** Expose Source Import wizard steps component ([9231a2b](https://github.com/dunay2/dvt/commit/9231a2b321e50e18a21ee0f11ed5d3d010414723))
* **web:** Expose Source Import wizard steps component ([c6e35bb](https://github.com/dunay2/dvt/commit/c6e35bb2a26eebea7f9a43674454a213e88e1291))
* **web:** Fail closed Canvas connection policy ([f4365e9](https://github.com/dunay2/dvt/commit/f4365e9982e630761ab9b398fcff47890693ae36))
* **web:** Fail closed Canvas connection policy ([c373797](https://github.com/dunay2/dvt/commit/c373797472fceb9061160975b11d77388142b943))
* **web:** Filter source import catalog by metadata category ([caceb0a](https://github.com/dunay2/dvt/commit/caceb0aa06f17c5bd936ffe7cfcb1db128ed632e))
* **web:** Filter source import catalog by metadata category ([cbd13f8](https://github.com/dunay2/dvt/commit/cbd13f8982ef573764fd4b395b1f58d3cee1df3b))
* **web:** Harden canvas source import proof ([603a328](https://github.com/dunay2/dvt/commit/603a3284bf84b4e008338c0bf9a73c52c1d74a60))
* **web:** Harden canvas source import proof ([6a9c817](https://github.com/dunay2/dvt/commit/6a9c817b612c2034892f7091cd98309f981358a9))
* **web:** Harden graph node card interactions ([d1c64ba](https://github.com/dunay2/dvt/commit/d1c64ba162d89e91bff3bb74acfbeead8dfdf564))
* **web:** Harden graph node card interactions ([62c6149](https://github.com/dunay2/dvt/commit/62c6149afa2f456048f338655cd748a147b2838c))
* **web:** Harden graph node card visual contract ([8ab3076](https://github.com/dunay2/dvt/commit/8ab3076a89906eea3a1343f546dd4eecb0b5b082))
* **web:** Harden graph node operational rail contract ([e913a61](https://github.com/dunay2/dvt/commit/e913a61713e3b731c5fcf045356c87f93eb17263))
* **web:** Harden graph node operational rail contract ([3e50644](https://github.com/dunay2/dvt/commit/3e506440920a6ca4567b7b9f70810889e5683e64))
* **web:** Harden live source import canvas proof ([5efaf92](https://github.com/dunay2/dvt/commit/5efaf927724de0e64be5715f1032fb5acc04c79c))
* **web:** Harden live source import canvas proof ([fdff633](https://github.com/dunay2/dvt/commit/fdff633eea521dda0ea419202531a6b796426d18))
* **web:** Harden Source Import active metadata panel ([49c3f29](https://github.com/dunay2/dvt/commit/49c3f295442425509223fd676bfe93b9992009e2))
* **web:** Harden Source Import active metadata panel ([e809cf0](https://github.com/dunay2/dvt/commit/e809cf08287032f5241827fcea6f361fda25e3f6))
* **web:** Harden source import catalog schema scope ([5896b25](https://github.com/dunay2/dvt/commit/5896b254cff31d43d57f134a3a07077fad2c9390))
* **web:** Harden source import catalog schema scope ([a206bf1](https://github.com/dunay2/dvt/commit/a206bf162024a2636345e2789b005a8edd152d09))
* **web:** Hide non-operable node toolbar actions ([31ef3c5](https://github.com/dunay2/dvt/commit/31ef3c5e98fd6d725ad3c6206ecb5bfcd3d1d849))
* **web:** Hide non-operable node toolbar actions ([2a0e10b](https://github.com/dunay2/dvt/commit/2a0e10bfa59e290f01b1611a251ab04914deef9c))
* **web:** Host canvas context menu in shell layer ([fb67004](https://github.com/dunay2/dvt/commit/fb6700438a71b674bbf4279667b9ccd7ccfe1a3a))
* **web:** Host canvas context menu in shell layer ([90b538b](https://github.com/dunay2/dvt/commit/90b538b4e67b8e5e023e7e81fa0bfb10eed880ea))
* **web:** Humanize graph node card titles ([b2bdfb7](https://github.com/dunay2/dvt/commit/b2bdfb71589f867ed29bb2f6faa7dd0eabae9a13))
* **web:** Humanize graph node card titles ([e814bda](https://github.com/dunay2/dvt/commit/e814bda374079422829f7550f77961a583c803c0))
* **web:** Humanize warehouse source card titles ([606b567](https://github.com/dunay2/dvt/commit/606b567d48bdc645dc9ef0d7d48a312431734ce8))
* **web:** Humanize warehouse source card titles ([4210b3d](https://github.com/dunay2/dvt/commit/4210b3dab7ebc8ca120035667bd83d9f751d0f1e))
* **web:** Include canonical model execution cost ([6fd925f](https://github.com/dunay2/dvt/commit/6fd925f3e79b15552f970920d17afbe4ee4d3e39))
* **web:** Invalidate stale Canvas autosaves after imports ([3e6aaff](https://github.com/dunay2/dvt/commit/3e6aaffbab57084f6b9ac29ce5289ba94f7faa58))
* **web:** Invalidate stale Canvas autosaves after imports ([e4f8a9f](https://github.com/dunay2/dvt/commit/e4f8a9fbda270a13e1df3a7929909f8a86308598))
* **web:** Keep Canvas context menu close behavior intentional ([2f1b567](https://github.com/dunay2/dvt/commit/2f1b5674b56840fdfd94fb6673b6c4b3b0d21017))
* **web:** Keep canvas context menu open after pointer echo ([9ae6601](https://github.com/dunay2/dvt/commit/9ae6601e120d551f4020cd05878690c734b8b0cb))
* **web:** Keep canvas context menu open after pointer echo ([495e77d](https://github.com/dunay2/dvt/commit/495e77d468fd1aeae855b9f5f801b527e8b8fc6d))
* **web:** Keep Canvas context menu open after right click ([9e4bc60](https://github.com/dunay2/dvt/commit/9e4bc60ec05a9d6ee48146d4c109a1520df06f14))
* **web:** Keep Canvas context menu open after right click ([e27d7e4](https://github.com/dunay2/dvt/commit/e27d7e403e3ebf62bd187c92e227efe7a45cc143))
* **web:** Keep Canvas context menu open through browser echo ([f427189](https://github.com/dunay2/dvt/commit/f427189834a44ad28962a8870c306895a1944642))
* **web:** Keep Canvas context menu open through browser echo ([7895376](https://github.com/dunay2/dvt/commit/7895376724dd066842e790bf08c25def7256d1af))
* **web:** Keep canvas context menu source import clickable ([ae52c9d](https://github.com/dunay2/dvt/commit/ae52c9d8e4c79fbac1e079efc21bbedaab874cf4))
* **web:** Keep canvas context menu source import clickable ([b0b36fc](https://github.com/dunay2/dvt/commit/b0b36fc069f6ce14f58f724180489671117eef1f))
* **web:** Keep Canvas node toolbar visible ([d4447f8](https://github.com/dunay2/dvt/commit/d4447f83d2133bc52396c1d9f9abcf3a29df4e6a))
* **web:** Keep Canvas source import in add catalog ([089ec16](https://github.com/dunay2/dvt/commit/089ec1688b1fe4003d3e85ae3dc5425ed71c29f3))
* **web:** Keep component summaries aligned with retired files ([a4c5125](https://github.com/dunay2/dvt/commit/a4c5125abe0732157b53c565af0229e38e6f86b1))
* **web:** Keep DVT node card runtime metrics ([1bfe57e](https://github.com/dunay2/dvt/commit/1bfe57ee5c3c9f06e3d9b5fa24bb5011f2b29f33))
* **web:** Keep DVT node card runtime metrics ([701cbd1](https://github.com/dunay2/dvt/commit/701cbd1155a3cfedd49f9e49d222f38d84ab65ee))
* **web:** Keep graph node card view ownership import resistant ([f2cbf50](https://github.com/dunay2/dvt/commit/f2cbf50fbb05841d76c456bb3eada9f7f95e59a7))
* **web:** Keep graph node card view ownership import resistant ([0125cb7](https://github.com/dunay2/dvt/commit/0125cb7eaf68ed7bb7d95098b1b87a36ae4a39d3))
* **web:** Keep recorded columns visible on canvas cards ([61bfac2](https://github.com/dunay2/dvt/commit/61bfac2efc97896f7aee8e86b663b12b55b8fccd))
* **web:** Keep recorded columns visible on canvas cards ([1a1f2cf](https://github.com/dunay2/dvt/commit/1a1f2cf5d36c25a46d4fcfb94c66d29b60336134))
* **web:** Keep source import selections visible through filters ([b591202](https://github.com/dunay2/dvt/commit/b5912021853fd5a0de8dd24914b12326b96ca559))
* **web:** Keep source import selections visible through filters ([11daf79](https://github.com/dunay2/dvt/commit/11daf798d8d5cbcee7ab6cd4af69676bee7ee10d))
* **web:** Label Canvas readiness blockers ([5381d19](https://github.com/dunay2/dvt/commit/5381d19a7506f7e6d88aa44f6ffd12a0ea045d7a))
* **web:** Label Canvas readiness blockers ([7f0750b](https://github.com/dunay2/dvt/commit/7f0750bbbe2925e6aef9067e36d8b00e0ef7e57f))
* **web:** Launch node context menu from toolbar ([d5ed6d2](https://github.com/dunay2/dvt/commit/d5ed6d24ea11e4096f460e301058a3f49da9c930))
* **web:** Launch node context menu from toolbar ([f3f3b7c](https://github.com/dunay2/dvt/commit/f3f3b7c7aa4efabe057419de28b847f76eaff551))
* **web:** Limit Source Import wizard rail patch ([834fd87](https://github.com/dunay2/dvt/commit/834fd878f019d98b30a28ccb36d5f958149e793c))
* **web:** Localize canvas node port labels ([3a64b96](https://github.com/dunay2/dvt/commit/3a64b9635401a3f20ea4a65ef8849a98187f22ab))
* **web:** Localize canvas node port labels ([e58e720](https://github.com/dunay2/dvt/commit/e58e720e56769e94525786b11fb1d29f9bf7360c))
* **web:** Make canvas node port hints keyboard reachable ([7720948](https://github.com/dunay2/dvt/commit/772094834d8263c504eda7a7a04170b19d8a4f33))
* **web:** Make canvas node port hints keyboard reachable ([110608d](https://github.com/dunay2/dvt/commit/110608d13dbbaed1d00837fe23a8dd8777b44b8e))
* **web:** Make Canvas operations drawer actionable ([c66b488](https://github.com/dunay2/dvt/commit/c66b4889197d1e49b7ae40c4ed3a6f4bc89fe901))
* **web:** Make Canvas operations drawer actionable ([aac787e](https://github.com/dunay2/dvt/commit/aac787ef70ac7e97e65679ffcfb1d97b551552c1))
* **web:** Make graph node card play affordance secondary ([9dafa4c](https://github.com/dunay2/dvt/commit/9dafa4ca3c52e3332bfe4843e428e8ff3a3c2fcf))
* **web:** Make graph node card play affordance secondary ([e87cc0e](https://github.com/dunay2/dvt/commit/e87cc0e14b015f9bfe3f770a25d39e9c30a0d671))
* **web:** Make Source Import live proof Temporal bootstrap actionable ([461df61](https://github.com/dunay2/dvt/commit/461df61c03e3240f108953374b23bc302221bc74))
* **web:** Make Source Import live proof Temporal bootstrap actionable ([6b3b723](https://github.com/dunay2/dvt/commit/6b3b723a78174213200c47d92a9022ae2134928e))
* **web:** Merge main into inspector token slice ([173195f](https://github.com/dunay2/dvt/commit/173195f88682f5ad90d5fc26ace7e120c5826699))
* **web:** Move connection compatibility ownership to edge authoring ([abc90c7](https://github.com/dunay2/dvt/commit/abc90c7cf54aed196720b565b05da4272a27310b))
* **web:** Move connection compatibility ownership to edge authoring ([de4c0c8](https://github.com/dunay2/dvt/commit/de4c0c8c3de83ed21b62ac8cf084b7f7641f4218))
* **web:** Move DBT node architecture ownership ([8e58218](https://github.com/dunay2/dvt/commit/8e58218e37df972257d67a4372aa5a2b66aceff1))
* **web:** Move DBT node architecture ownership ([dc34014](https://github.com/dunay2/dvt/commit/dc34014dc5eaa7574f6ff5a01b439f543ec07e8a))
* **web:** Move project commands out of canvas menu ([ad519fc](https://github.com/dunay2/dvt/commit/ad519fce99f09907ab3be7b210d1c189c04f6c4d))
* **web:** Name Canvas preview commands by intent ([c079982](https://github.com/dunay2/dvt/commit/c07998292271602ec9510314aa8e06bdde00ab07))
* **web:** Name Canvas preview commands by intent ([61487fc](https://github.com/dunay2/dvt/commit/61487fc3d15b00d15b2b0dc444af97cb63b3eb11))
* **web:** Normalize canvas feature mechanization manifests ([fe9746c](https://github.com/dunay2/dvt/commit/fe9746cbf61b3a490a5f328c2627ba9761f5fbbd))
* **web:** Open node workbench only from node context ([6c43bc0](https://github.com/dunay2/dvt/commit/6c43bc0c2e78dd0dc250d1b95d67fa1a7523f419))
* **web:** Open node workbench only from node context ([6af1c15](https://github.com/dunay2/dvt/commit/6af1c15116d5a70642bf8e1007bbd91effa6187f))
* **web:** Open operations drawer for Canvas preview E2E ([cf609e8](https://github.com/dunay2/dvt/commit/cf609e8d356b853ed55c2dca9790c8c0df819881))
* **web:** Prefer source table titles on graph cards ([dca0f6d](https://github.com/dunay2/dvt/commit/dca0f6ddd4fb0505d898c39c5fddde8b6c84b940))
* **web:** Prefer source table titles on graph cards ([8b83df3](https://github.com/dunay2/dvt/commit/8b83df3dcb5a96441fc2d6520bc3bdc4bfb702da))
* **web:** Preserve Canvas browser echo flow ([752bbb7](https://github.com/dunay2/dvt/commit/752bbb7ee40527c7962960ba012ebceb3133aa07))
* **web:** Preserve Canvas source imports across autosave races ([468e0dc](https://github.com/dunay2/dvt/commit/468e0dc919f5c9b42fae6994b4d22bb5dcdf85ab))
* **web:** Preserve Canvas source imports across autosave races ([51eaf21](https://github.com/dunay2/dvt/commit/51eaf2136835cf9f9b21de35e67dc1d1f7dd3718))
* **web:** Preserve Canvas workbench drafts across sections ([f50fdec](https://github.com/dunay2/dvt/commit/f50fdec9753cb9d06cf4b6a1f4fea4c78b1d48d3))
* **web:** Preserve Canvas workbench drafts across sections ([244f3dd](https://github.com/dunay2/dvt/commit/244f3dd3b892fb066511e4bf5561d34d6caf8924))
* **web:** Preserve DVT source table paths on graph cards ([1d09dbb](https://github.com/dunay2/dvt/commit/1d09dbbe391f89c03d7bb0c49f23195d86a7c071))
* **web:** Preserve DVT source table paths on graph cards ([73ecf1b](https://github.com/dunay2/dvt/commit/73ecf1ba3563f8addd85baaf6925f482c543fb30))
* **web:** Preserve graph node plugin identity ([28bd706](https://github.com/dunay2/dvt/commit/28bd706bc13f511d27d76c536500a4219615ee3f))
* **web:** Preserve graph node schema drift health tone ([a52b704](https://github.com/dunay2/dvt/commit/a52b704d72fb59f1bd8b52586f92faee965f44a4))
* **web:** Preserve graph node schema drift health tone ([4ae38da](https://github.com/dunay2/dvt/commit/4ae38da26b4c6b7b308c2d8404a25a1d7b25c9e2))
* **web:** Preserve local canvas removals on draft reload ([c895ae8](https://github.com/dunay2/dvt/commit/c895ae8d2cf12c65630ee8c57dc07bf27036f4fd))
* **web:** Preserve recorded columns through impact decoration ([3f21dca](https://github.com/dunay2/dvt/commit/3f21dca52237731278931ede2f764b0f080baaf5))
* **web:** Preserve restored canvas draft authority ([4cf9a01](https://github.com/dunay2/dvt/commit/4cf9a0128bcc8ffdb59cde25acd824585fd01ebb))
* **web:** Preserve running node status tone ([ab31aa7](https://github.com/dunay2/dvt/commit/ab31aa72bd8be4543046dd08cb9383c82896b8eb))
* **web:** Preserve running node status tone ([4e186dc](https://github.com/dunay2/dvt/commit/4e186dc641fadee2a88fe8fcba8197a0db4e1661))
* **web:** Preserve source import byte-size command payload ([9286a2f](https://github.com/dunay2/dvt/commit/9286a2fe12e35e8b5ab20e2fe5b418f212e70b2e))
* **web:** Preserve source import byte-size command payload ([e84ceb1](https://github.com/dunay2/dvt/commit/e84ceb138fac9a0e9d5af4c7ce28720153a18c59))
* **web:** Preserve warning graph node card status ([83324f5](https://github.com/dunay2/dvt/commit/83324f53dadc86d2306cbbf0d86a91b788be9458))
* **web:** Preserve warning graph node card status ([51019d9](https://github.com/dunay2/dvt/commit/51019d9dccbded62b8fdeac335b17d986b594d28))
* **web:** Prevent operational rail duplicate keyboard activation ([ab5ebfd](https://github.com/dunay2/dvt/commit/ab5ebfd5dc97399c92db3e9a0883331b78565b11))
* **web:** Prevent operational rail duplicate keyboard activation ([c90cae4](https://github.com/dunay2/dvt/commit/c90cae413b9c2863f22bd56a1e6a16d7a68586ac))
* **web:** Project canvas port compatibility hints ([c3807c2](https://github.com/dunay2/dvt/commit/c3807c2cbbee2d3c4708e9752ad85bc5e9ccea50))
* **web:** Project canvas port compatibility hints ([5de3110](https://github.com/dunay2/dvt/commit/5de31104e5b807518df38d3253b2f6da02889e9b))
* **web:** Project source last refresh in graph node cards ([95bd67f](https://github.com/dunay2/dvt/commit/95bd67f699d151a33d8306a59f961f4b9861a38a))
* **web:** Project source last refresh in graph node cards ([aaee6f2](https://github.com/dunay2/dvt/commit/aaee6f2573c331c0b358a1226764e6c97e97d425))
* **web:** Project transform input columns in node workbench ([b31b506](https://github.com/dunay2/dvt/commit/b31b506695f10da72746bdbe4892a359a0ec77cf))
* **web:** Project transform input columns in node workbench ([d2daa3c](https://github.com/dunay2/dvt/commit/d2daa3c77dde62026f03de8f036806c68c762bf1))
* **web:** Project warehouse sources into dbt artifacts ([354ca44](https://github.com/dunay2/dvt/commit/354ca44207b2a2e36279af9ab483e5223a771a9c))
* **web:** Project warehouse sources into dbt artifacts ([e2eaf1d](https://github.com/dunay2/dvt/commit/e2eaf1d031d136fea627731904dd752f829b0c25))
* **web:** Prove live source import connection flow ([665f4ab](https://github.com/dunay2/dvt/commit/665f4ab0352ef1ff3696d626b6ba7911d8fa5e5c))
* **web:** Prove live source import connection flow ([8fe8ee2](https://github.com/dunay2/dvt/commit/8fe8ee29ab1b63f88cd260ae42da19133dad412b))
* **web:** Prove source import metadata cards ([9f1367b](https://github.com/dunay2/dvt/commit/9f1367b1db231c47a59b6a5d80f17e9cd858c819))
* **web:** Prove source import metadata cards ([dc70363](https://github.com/dunay2/dvt/commit/dc7036393ba8870830a4c9fbb2620f8ecdca8bd1))
* **web:** Prune graph node card ownership ([605c1b8](https://github.com/dunay2/dvt/commit/605c1b8d328616a7c5cfe587ebfa4292a5bb75e4))
* **web:** Prune graph node card ownership ([e28e5df](https://github.com/dunay2/dvt/commit/e28e5df4d4bc1ad293b90483281da4c4573cd631))
* **web:** Read DBT relationship test arguments ([8241089](https://github.com/dunay2/dvt/commit/8241089ac9298508a0973b58d210063ee354f107))
* **web:** Read nested DBT source titles ([dfa43ec](https://github.com/dunay2/dvt/commit/dfa43ec2c4d177b1ae6f1db65d463a4d89273e88))
* **web:** Reconcile canvas registry shell port ownership ([82ea608](https://github.com/dunay2/dvt/commit/82ea608c386f62c7218f433663a3e6c3f159b3dc))
* **web:** Reconcile canvas registry shell port ownership ([16d9476](https://github.com/dunay2/dvt/commit/16d947624f8fdb818af48ca5395403b40956d67b))
* **web:** Reconcile canvas workbench ownership ([4c73e76](https://github.com/dunay2/dvt/commit/4c73e76eccf18a369c6bbc2c3730c74ea107db71))
* **web:** Reconcile canvas workbench ownership ([432aa44](https://github.com/dunay2/dvt/commit/432aa4412d862cc90ca3e73d6360b09ffc02b620))
* **web:** Reconcile frozen canvas node draggability ([b6d5fc3](https://github.com/dunay2/dvt/commit/b6d5fc3c2667641035608c8d697e8664ffeb294c))
* **web:** Reconcile source import catalog feature rails ([022a2c9](https://github.com/dunay2/dvt/commit/022a2c9649bfe99a1800f2065deed6a97dc714fa))
* **web:** Register canvas node port handle component ([feff22a](https://github.com/dunay2/dvt/commit/feff22a6d5c2eb799210216c469f6e52d1dd6b18))
* **web:** Register canvas node port handle component ([2df194a](https://github.com/dunay2/dvt/commit/2df194a0d03716b6ce8b4fc17dce2451dc3eb782))
* **web:** Register canvas node shell component ([92f1d97](https://github.com/dunay2/dvt/commit/92f1d97c597efddcdf1fa6caa68444e92a802e6e))
* **web:** Register canvas node shell component ([c728f39](https://github.com/dunay2/dvt/commit/c728f39bff09e41ffeadc14f256a41debfa2875a))
* **web:** Register Canvas preview drawer helper manifest ([b7c2a0b](https://github.com/dunay2/dvt/commit/b7c2a0bd66843ba27de2aa229cda9ac1d452abd6))
* **web:** Register graph node leaf component rails ([1d5228d](https://github.com/dunay2/dvt/commit/1d5228da9a3eec85fcea075eba735ef5025ec9f6))
* **web:** Register graph node leaf component rails ([be55a72](https://github.com/dunay2/dvt/commit/be55a72f2b9aaf478a21bfa25b21292a557a0460))
* **web:** Reject unsupported source import grouping ([26b97a4](https://github.com/dunay2/dvt/commit/26b97a4c59f45ced7f63bb24d88839887bdcd993))
* **web:** Reject unsupported source import grouping ([974d1d6](https://github.com/dunay2/dvt/commit/974d1d63141ed90dca5886fc295252ca9b180097))
* **web:** Remove duplicate Canvas source menu action ([e932ae6](https://github.com/dunay2/dvt/commit/e932ae658f5b66d014afb0503375bf67cf001db0))
* **web:** Remove duplicate Canvas source menu action ([4b4f503](https://github.com/dunay2/dvt/commit/4b4f5038ff544207f8da8afa53d9640a0abe2776))
* **web:** Render graph node operational metric tones ([1a750ac](https://github.com/dunay2/dvt/commit/1a750ac927049b0e4ec5ef888433357d7e13e0dc))
* **web:** Render graph node operational metric tones ([1f58a98](https://github.com/dunay2/dvt/commit/1f58a9847cc091dc86d1251664769b14c683127d))
* **web:** Restore Canvas editing after import invalidation ([c044d82](https://github.com/dunay2/dvt/commit/c044d8297d49e833c091426abb71a5218691ad6d))
* **web:** Restore source import presentation test contracts ([fa9d8a9](https://github.com/dunay2/dvt/commit/fa9d8a95de4091e9e9d81576baac4d9324ed2d38))
* **web:** Restore source import review boundary ([14728f0](https://github.com/dunay2/dvt/commit/14728f07c2660669f2fe11fc09b348286f226d07))
* **web:** Retire ambiguous Canvas plan copy ([5239adb](https://github.com/dunay2/dvt/commit/5239adbaae3e8c78c4b251503bc0b394ab01f5af))
* **web:** Retire ambiguous Canvas plan copy ([4249253](https://github.com/dunay2/dvt/commit/4249253c25b48b73ae3d3c39ff2cbe79d393415d))
* **web:** Retire Canvas graph tab state ([d4e19a9](https://github.com/dunay2/dvt/commit/d4e19a9627b5a43e351be03194a32ff41b33bbf2))
* **web:** Retire Canvas graph tab state ([068b456](https://github.com/dunay2/dvt/commit/068b45628c3f977ab1efaabbf7f0867db19c0403))
* **web:** Retire Canvas workbench tabs and plan copy drift ([079145f](https://github.com/dunay2/dvt/commit/079145f4220479f1d9c3343309e548a45a698b77))
* **web:** Retire Canvas workbench tabs and plan copy drift ([a44d050](https://github.com/dunay2/dvt/commit/a44d0509e0c3c7a74978b7a2c98af6c436f635a1))
* **web:** Retire duplicate context menu feature rail ([f8d0e90](https://github.com/dunay2/dvt/commit/f8d0e90cac5f5dcd93e12822b8eb2f29345be64b))
* **web:** Retire duplicate source import review rail ([9d629b4](https://github.com/dunay2/dvt/commit/9d629b47eac04fc0fd8cfa8d78f714ded1459f82))
* **web:** Retire fixed inspector architecture paths ([04a3a2b](https://github.com/dunay2/dvt/commit/04a3a2be322c750f54f95fb1c8e118cd30d90372))
* **web:** Reuse Canvas context menu rail owner ([92cf896](https://github.com/dunay2/dvt/commit/92cf896d2c72da530b4b40feb457562797d53117))
* **web:** Reuse cataloged graph test updater ([01d8b3a](https://github.com/dunay2/dvt/commit/01d8b3a66a89e81f1e05d77010822fb3adff656e))
* **web:** Route canvas validation through operational drawer ([7f0c5bc](https://github.com/dunay2/dvt/commit/7f0c5bcc0036f261f178a9428d61a04711a5c0cd))
* **web:** Route canvas validation through operational drawer ([10d5808](https://github.com/dunay2/dvt/commit/10d58089e383e570593821c9ee74645f56c34d2d))
* **web:** Scope Canvas node workbench authoring by section ([9a5a9d6](https://github.com/dunay2/dvt/commit/9a5a9d620c6fb9b3f4ae19685b9ee22a86285b69))
* **web:** Scope Canvas node workbench authoring by section ([30885c6](https://github.com/dunay2/dvt/commit/30885c6f35dfa8d066703fa80e6606c8077f80f2))
* **web:** Scope source import schema selection by database ([ae1daa6](https://github.com/dunay2/dvt/commit/ae1daa676823f7eb4f8118be6b23782f85de9ea9))
* **web:** Scope source import schema selection by database ([e6a77d0](https://github.com/dunay2/dvt/commit/e6a77d0700e9b415b56129488443e7080e47e985))
* **web:** Separate inspector visual tokens ([99ac1f3](https://github.com/dunay2/dvt/commit/99ac1f33eac49d93085b440465ac230a2922e38e))
* **web:** Separate inspector visual tokens ([88be542](https://github.com/dunay2/dvt/commit/88be54233816b5bba21d20bf146e6cdb7c7747ef))
* **web:** Show canvas port compatibility hints ([795c6cf](https://github.com/dunay2/dvt/commit/795c6cf47478f582e235479c53d1477a716da5ec))
* **web:** Show canvas port compatibility hints ([979bcd9](https://github.com/dunay2/dvt/commit/979bcd9941a2c840948b598ed01e167fb28e72be))
* **web:** Show connected dbt tests in node workbench ([e7d1877](https://github.com/dunay2/dvt/commit/e7d187786ab2d892afe30bdb950a7a96b900aa00))
* **web:** Show connected dbt tests in node workbench ([b5b21c9](https://github.com/dunay2/dvt/commit/b5b21c9559d9886af5df5f5f0ffe68acb530ca34))
* **web:** Show DBT relationship test targets ([3932362](https://github.com/dunay2/dvt/commit/3932362bc33be9f29ca0ab466a1c40a16120f422))
* **web:** Show DBT relationship test targets ([b5adb66](https://github.com/dunay2/dvt/commit/b5adb665793ee1c951f86a46d9af240f4af9212d))
* **web:** Show selected source columns before import ([aed071f](https://github.com/dunay2/dvt/commit/aed071f5133f4c8c972ad8bff7ddb35e77cd3141))
* **web:** Show selected source columns before import ([48e57e0](https://github.com/dunay2/dvt/commit/48e57e0107051666dcc182fdf2e4ed864e2eee66))
* **web:** Show source import registry path before attach ([db04687](https://github.com/dunay2/dvt/commit/db0468760c8d55759d4dafa6c35d88cb21fa0a89))
* **web:** Show source import registry path before attach ([4afeb8e](https://github.com/dunay2/dvt/commit/4afeb8ef56f6c4000fc916b05c85dbc4f88dd747))
* **web:** Show Source Import review metrics ([f6c6563](https://github.com/dunay2/dvt/commit/f6c6563d48d16cc0c74e40f06b97d4b79c8d7ca3))
* **web:** Show Source Import review metrics ([51f31ce](https://github.com/dunay2/dvt/commit/51f31ce9aefa0d7002bd751f0e76d136bf30a5a9))
* **web:** Show unavailable freeze action in node toolbar ([f96f8dd](https://github.com/dunay2/dvt/commit/f96f8dd0ca21381a02a396a0c896e77d850bcf4a))
* **web:** Show unavailable freeze action in node toolbar ([64190e5](https://github.com/dunay2/dvt/commit/64190e52ca4f810bb0b0718a1aec0b37d3b0696b))
* **web:** Split graph node card view presentation ownership ([aa25c21](https://github.com/dunay2/dvt/commit/aa25c214d7eb593a66b3b42858b32fe8136220c4))
* **web:** Split graph node card view presentation ownership ([446f12b](https://github.com/dunay2/dvt/commit/446f12b604a1a1c3c763113bac6bf0ff0c1c2e09))
* **web:** Split graph visual token ownership ([180733e](https://github.com/dunay2/dvt/commit/180733e5fbadd8c4eb6d7a7beb319f14f61f3653))
* **web:** Split graph visual token ownership ([133e6d0](https://github.com/dunay2/dvt/commit/133e6d0fb3c98e144a017f363578306890d5cef4))
* **web:** Stabilize Canvas live source import proof ([983a9ee](https://github.com/dunay2/dvt/commit/983a9eed3c53c22e5a183fc7db69be3b310834a3))
* **web:** Stabilize Canvas live source import proof ([2f59bb5](https://github.com/dunay2/dvt/commit/2f59bb5171002b63241b8a59e013cced20a4e46f))
* **web:** Stabilize Canvas source dialog CI checks ([98076a4](https://github.com/dunay2/dvt/commit/98076a4c533c9cde97787d0695115d3ca4c21970))
* **web:** Stabilize graph node card width ([74af9f1](https://github.com/dunay2/dvt/commit/74af9f1612970799076c03b51d42e387d2d8f759))
* **web:** Stabilize graph node card width ([6ec947b](https://github.com/dunay2/dvt/commit/6ec947b4bc00ef64ad047ec191791a0b9370d0d4))
* **web:** Tokenize graph node card icon tones ([865e559](https://github.com/dunay2/dvt/commit/865e559a310f678aa8ab199bb7379f672a15328f))
* **web:** Tokenize graph node card icon tones ([779e905](https://github.com/dunay2/dvt/commit/779e905b68ab6f2c559942825d2fdebf7a8e85c5))
* **web:** Use Canvas spatial add grammar ([5e8bf5c](https://github.com/dunay2/dvt/commit/5e8bf5ca29ddc760b9c9f3722daf26b4725cb3d7))
* **web:** Use Canvas spatial add grammar ([a42581a](https://github.com/dunay2/dvt/commit/a42581aadd7066c1881fc331b5666a6001b77efa))
* **web:** Use collision-free source schema grouping ([d3d2fe7](https://github.com/dunay2/dvt/commit/d3d2fe7db8587d833ba85ad2d2cd4b8df1cbd2fd))
* **web:** Use human labels for canvas port compatibility ([a5502d1](https://github.com/dunay2/dvt/commit/a5502d1edddad48910b44c05e9e048a1a9b54644))
* **web:** Use human labels for canvas port compatibility ([872401b](https://github.com/dunay2/dvt/commit/872401b7d962cc6af2ee35b7dc1a01b5b7bf08f1))
* **web:** Use structured source review selectors ([c0ffa44](https://github.com/dunay2/dvt/commit/c0ffa449c7e23161a44a51ee18e6c044d1c718a1))
* **web:** Use structured source review selectors ([9235bf7](https://github.com/dunay2/dvt/commit/9235bf752ddae496a9906ff36e62942f71644e4a))
* **web:** Use structured source schema identity keys ([2204f14](https://github.com/dunay2/dvt/commit/2204f1414e72ad2dda2904c06b5af37ec5a592f3))
* **web:** Use structured source schema identity keys ([05251a0](https://github.com/dunay2/dvt/commit/05251a0f834899918e528306145333d459dd7476))
* **web:** Use structured source table identity keys ([1dcd795](https://github.com/dunay2/dvt/commit/1dcd795f3de0c27d2e2837406844b08696afae48))
* **web:** Use structured source table identity keys ([84042eb](https://github.com/dunay2/dvt/commit/84042eb971f7caa6e6d54bdfe0c62224a568d519))


### Performance Improvements

* **ci:** Bound rail vocabulary dashboard rollups ([96be538](https://github.com/dunay2/dvt/commit/96be538af7ffacef9cd0951b51328f9b529b179f))
* **ci:** Bound rail vocabulary dashboard rollups ([963f63e](https://github.com/dunay2/dvt/commit/963f63e4dad01cb091c41cc43c8b0a46605c01a7))
* **ci:** Materialize code symbol duplicate query inputs ([56e5c16](https://github.com/dunay2/dvt/commit/56e5c16958195fff4c30c7940d3a14dc9f14748d))
* **ci:** Materialize code symbol duplicate query inputs ([83a8300](https://github.com/dunay2/dvt/commit/83a830041020ad00dc23adc95cbd3faa95826e26))
* **docs:** Accelerate Planning DB component profile reads ([c563dd4](https://github.com/dunay2/dvt/commit/c563dd47481e6bee86e405d4e8735021d2014d9d))
* **docs:** Accelerate Planning DB component profile reads ([c44f80c](https://github.com/dunay2/dvt/commit/c44f80c5ad9cb569d15d47acf26127fec890b0ff))
* **docs:** Materialize component drift rule evaluations ([12d2ba9](https://github.com/dunay2/dvt/commit/12d2ba9c060bdbb1d56c61aa3a360372aa767ccc))
* **docs:** Materialize component drift rule evaluations ([fe205ef](https://github.com/dunay2/dvt/commit/fe205ef91d2911ffce88a5e926ebbc1c7fedf974))
* **docs:** Materialize component ownership integrity reads ([d1dd530](https://github.com/dunay2/dvt/commit/d1dd53033f5859afbd4a0481f12d0c6ff984bffa))
* **docs:** Materialize component ownership integrity reads ([7504e68](https://github.com/dunay2/dvt/commit/7504e687fc77fc9f00b15af05844b2ada4265f07))
* **docs:** Speed feature mechanization symbol lookup ([3a0771c](https://github.com/dunay2/dvt/commit/3a0771cf4c11295ba66f8763000753a4906a0d1b))
* **docs:** Speed feature mechanization symbol lookup ([dd216f5](https://github.com/dunay2/dvt/commit/dd216f54bf7a0d7f132449ef5b53ea6d0f4b0526))
* **docs:** Speed up component integrity path coverage ([7603e1d](https://github.com/dunay2/dvt/commit/7603e1df8d1856227ed8e94f25878c53ba22f42b))
* **docs:** Speed up component integrity path coverage ([ffb2ada](https://github.com/dunay2/dvt/commit/ffb2ada6f5bea06f0cdaa2c877edee273038eb9a))

## [1.1.0](https://github.com/dunay2/dvt/compare/v1.0.0...v1.1.0) (2026-06-30)


### Features

* **docs:** Add Canvas component registry drift guard ([71da820](https://github.com/dunay2/dvt/commit/71da8206955f40bb4dee468c2c1d60708e6c598b))
* **docs:** Add Canvas CQ rail drift guard ([#1752](https://github.com/dunay2/dvt/issues/1752)) ([bc54ab4](https://github.com/dunay2/dvt/commit/bc54ab4dc7efb8ad4be4922ed87f994fac904f76))
* **docs:** Add Canvas UX DB traceability backlog query ([ed82191](https://github.com/dunay2/dvt/commit/ed821911eb5f4618e042682a40a019149a0a00d2))
* **docs:** Classify Canvas visual palette tokens ([571289c](https://github.com/dunay2/dvt/commit/571289cb42b47889db25004f7a4a01197a72a412))
* **docs:** Focus Canvas registry drift on UI surfaces ([df026cd](https://github.com/dunay2/dvt/commit/df026cd3f4f984098429faac6d540dfef7b8b5e5))
* **docs:** Normalize Canvas CQ rail vocabulary ([#1753](https://github.com/dunay2/dvt/issues/1753)) ([5bc1cbd](https://github.com/dunay2/dvt/commit/5bc1cbd5488c73fd3be8de888e6d0526260ffd9f))
* **docs:** Persist Canvas UX acceptance catalog in Planning DB ([#1751](https://github.com/dunay2/dvt/issues/1751)) ([e7c778f](https://github.com/dunay2/dvt/commit/e7c778f426ae365d498637bf82743263566a2945))
* **docs:** Persist Canvas UX specification records in DB ([0064348](https://github.com/dunay2/dvt/commit/006434847f7a5e9280d425c4d9cd19b0d89fdd03))
* **docs:** Reconcile Canvas component ownership backlog ([62fb57f](https://github.com/dunay2/dvt/commit/62fb57feece74357b4d08ab877134abd0d8e59a8))
* **web:** Add Canvas node floating toolbar ([bf91307](https://github.com/dunay2/dvt/commit/bf91307934dd0722b4ee3c8fea5a185f4e6578d7))
* **web:** Add Canvas node floating toolbar ([7cc288c](https://github.com/dunay2/dvt/commit/7cc288c79f6c30aeabe516daf706f3aa18cab398))
* **web:** Add compact Canvas run status to top bar ([48fb70c](https://github.com/dunay2/dvt/commit/48fb70c7727317f26aa4e95e08cf11d99f196f78))
* **web:** Add compact Canvas run status to top bar ([ee3e9c1](https://github.com/dunay2/dvt/commit/ee3e9c17ede67a48ff861757473cc6644ea30df9))
* **web:** Add DB-first Canvas context menu catalog ([de76c88](https://github.com/dunay2/dvt/commit/de76c887d7bd67bb7f22c0d80f90ed0519bf6753))
* **web:** Add graph node health popover ([6705ec1](https://github.com/dunay2/dvt/commit/6705ec1061d6e0506f62d952ed16110b91d48cff))
* **web:** Add node-card play affordance ([67a6d8b](https://github.com/dunay2/dvt/commit/67a6d8be80033b14ac258ccaba7f1afc99e6af31))
* **web:** Add node-card play affordance ([b9d7e5e](https://github.com/dunay2/dvt/commit/b9d7e5efd53577201ee5ec4a9573304cfd2421c0))
* **web:** Add operational graph node card surface ([0d8bd13](https://github.com/dunay2/dvt/commit/0d8bd139dbbd25cd5ce475fa8e6d1a489f7e6064))
* **web:** Add operational graph node card surface ([dab27cf](https://github.com/dunay2/dvt/commit/dab27cf21a07df29862a0d62fe8b9b145a193f4a))
* **web:** Expose source column constraints ([d8c9e2f](https://github.com/dunay2/dvt/commit/d8c9e2f0f50bee0c72d39a02a69041f603ff3442))
* **web:** Expose source column constraints ([171625c](https://github.com/dunay2/dvt/commit/171625c64a82f03ab702e38fb0d6c251f8b3552c))
* **web:** Extract graph node card presentation leaves ([a4d65f8](https://github.com/dunay2/dvt/commit/a4d65f81698238826950d12a9e2580198c046882))
* **web:** Improve canvas node port affordances ([ee979e2](https://github.com/dunay2/dvt/commit/ee979e2c047db132439bc88d8bbc6598ad46f4b0))
* **web:** Preserve Canvas node workbench source metadata ([385a9d2](https://github.com/dunay2/dvt/commit/385a9d221a27666cf12333daff5ba366c206edbd))
* **web:** Preserve Canvas node workbench source metadata ([565d702](https://github.com/dunay2/dvt/commit/565d70272f24ff50ca2ab5d758c5532534024b47))
* **web:** Show dbt test semantics in node workbench ([70463f5](https://github.com/dunay2/dvt/commit/70463f5a15ed9f8928a72ce8ab6b5ca8f66e3a04))
* **web:** Show dbt test semantics in node workbench ([3be9609](https://github.com/dunay2/dvt/commit/3be96095b66611cb1d60e9c60b4850282e974905))


### Bug Fixes

* **api:** Populate Source Import Postgres metadata ([013a6da](https://github.com/dunay2/dvt/commit/013a6da4eb37b81dbbf4128b04502781470d1612))
* **api:** Populate Source Import Postgres metadata ([018e460](https://github.com/dunay2/dvt/commit/018e460ea40af63af512f7547dcf261561c66794))
* **ci:** Classify canvas source import live proof runner ([4cab476](https://github.com/dunay2/dvt/commit/4cab4762c509b06795a3c20e7f6323bafff8a550))
* **ci:** Reuse prepush stamp across branch publish ([5498b16](https://github.com/dunay2/dvt/commit/5498b165a8fe9dfc1e51a8b502d335d101820dd3))
* **ci:** Reuse prepush stamp across branch publish ([ffad63a](https://github.com/dunay2/dvt/commit/ffad63a616a2c0377c7515b13947424a8ec21d06))
* **deps:** Override vulnerable Temporal protobuf dependency ([35bbbbf](https://github.com/dunay2/dvt/commit/35bbbbf14ed0c5adfd60afbaf666bd2a9fd381d6))
* **docs:** Canonicalize Canvas execution preview rail ([163c5c1](https://github.com/dunay2/dvt/commit/163c5c1857d675330c9e99ee7f687bab71a1750b))
* **docs:** Canonicalize Canvas execution preview rail ([63e9b36](https://github.com/dunay2/dvt/commit/63e9b362b1a14a7d73315c7fb03ba6a67e732ad4))
* **docs:** Complete canvas context menu rail manifest ([f4cb4f3](https://github.com/dunay2/dvt/commit/f4cb4f373dd094695a83989614c3fb563c85ed35))
* **docs:** Handle Canvas preview rail alias casing ([49a777d](https://github.com/dunay2/dvt/commit/49a777d770521c5be26f7779dfbca233151a2f06))
* **docs:** Honor Canvas drift query filters ([1ab8f60](https://github.com/dunay2/dvt/commit/1ab8f60ee24356b9df7f342f7590f6206c684dfe))
* **docs:** Honor Canvas drift query filters ([30b2da7](https://github.com/dunay2/dvt/commit/30b2da720b79737719af688aba7d533eb926071c))
* **docs:** Keep planned Canvas backlog out of maturity blockers ([9629db5](https://github.com/dunay2/dvt/commit/9629db5464d378b40b487a0fd1fb822590e6fee1))
* **docs:** Model canvas context menu ownership in Planning DB ([c919d65](https://github.com/dunay2/dvt/commit/c919d65b414dd9722f273cce1be1717d2e309cfc))
* **docs:** Model canvas context menu ownership in Planning DB ([32be5fc](https://github.com/dunay2/dvt/commit/32be5fc9a950ebb047a4de6f959c5efc07e8dc01))
* **docs:** Reconcile canvas context menu DB rails ([863f3a5](https://github.com/dunay2/dvt/commit/863f3a51624cef6cc1677f00d9bbef2803bd22f8))
* **docs:** Retire duplicate Canvas context menu rails ([874d6b8](https://github.com/dunay2/dvt/commit/874d6b8f72b750d224e749aa2cd522c3f10bf83e))
* **docs:** Roll up same-owner rail evidence ([ddaf43b](https://github.com/dunay2/dvt/commit/ddaf43b1d2a048892007e2776158eea69f204b78))
* **docs:** Roll up same-owner rail evidence ([d95349a](https://github.com/dunay2/dvt/commit/d95349adc48182aac07af7bd3b39b9e033bf911e))
* **web:** Align Canvas drift guard with node shell ([6591bd9](https://github.com/dunay2/dvt/commit/6591bd9bf7061e3f5953bf7d1d0f03ac1239869e))
* **web:** Align Canvas node toolbar with card ([4c51edf](https://github.com/dunay2/dvt/commit/4c51edfeec2af703043368bf8e1ab431df5f1163))
* **web:** Align Canvas node toolbar with card ([bd076c4](https://github.com/dunay2/dvt/commit/bd076c430e74ec29a5be9c05448b88e133d53c48))
* **web:** Align Canvas preview route proof ([b10c618](https://github.com/dunay2/dvt/commit/b10c6184af0c4c89e6fd8c176e65df563268efde))
* **web:** Align Canvas preview route proof ([820a52b](https://github.com/dunay2/dvt/commit/820a52bb6ac568a46e320198f0033c50a3411771))
* **web:** Align English execution preview copy ([afaf944](https://github.com/dunay2/dvt/commit/afaf944e4308dace89720949d8d8942b72a12714))
* **web:** Align English execution preview copy ([08372ec](https://github.com/dunay2/dvt/commit/08372ec9d0d4f82c31ab3e7e1b47dfab1edaa2f3))
* **web:** Align Spanish execution preview copy ([5a06d79](https://github.com/dunay2/dvt/commit/5a06d799826b5c65fcbd150658462d7402593386))
* **web:** Align Spanish execution preview copy ([579c5dc](https://github.com/dunay2/dvt/commit/579c5dcb92dcf5056f78cac449d31243d21864b6))
* **web:** Avoid bogus connected dbt test types ([f62c4a6](https://github.com/dunay2/dvt/commit/f62c4a635511a4c4c81a8750e4b2ff9922366e79))
* **web:** Clear node toolbar when owner is removed ([245360a](https://github.com/dunay2/dvt/commit/245360a3a62f5e0ed1b51af3544c4b0f16c8e2ef))
* **web:** Close Canvas review feedback before product work ([a2ee95b](https://github.com/dunay2/dvt/commit/a2ee95b1b77e2c1a60b6979fcf402c5af6e7dee8))
* **web:** Close Canvas review feedback before product work ([266a331](https://github.com/dunay2/dvt/commit/266a331a803afc1b136d9b732eb5de8ca1ae9689))
* **web:** Close visible Canvas UX gates ([6035a3a](https://github.com/dunay2/dvt/commit/6035a3a0dc70c7dad34ab8dd93b94c28a68df70b))
* **web:** Close visible Canvas UX gates ([49b9242](https://github.com/dunay2/dvt/commit/49b9242fb3a7fba9b358e2adc1971c64d13366c4))
* **web:** Complete Canvas policy feature manifest ([3ebdb76](https://github.com/dunay2/dvt/commit/3ebdb765cf813a4677ea4da58ee1b8d79a6e0d09))
* **web:** Constrain Canvas pointer echo suppression ([11ac0fd](https://github.com/dunay2/dvt/commit/11ac0fdd3308802621ec1308d3473c149beb0803))
* **web:** Constrain Canvas pointer echo suppression ([161485b](https://github.com/dunay2/dvt/commit/161485b4f72d68a9db3ee610bb6d7d3d5367faa8))
* **web:** Consume Canvas context menu pointer echo ([b99f1b6](https://github.com/dunay2/dvt/commit/b99f1b661382613ab9720649e60ab6ada0ea7a4c))
* **web:** Consume Canvas context menu pointer echo ([ee13821](https://github.com/dunay2/dvt/commit/ee138211a070d1b683e1f4d01f7b947d4e0e81a1))
* **web:** Fail closed Canvas connection policy ([f4365e9](https://github.com/dunay2/dvt/commit/f4365e9982e630761ab9b398fcff47890693ae36))
* **web:** Fail closed Canvas connection policy ([c373797](https://github.com/dunay2/dvt/commit/c373797472fceb9061160975b11d77388142b943))
* **web:** Harden graph node card interactions ([d1c64ba](https://github.com/dunay2/dvt/commit/d1c64ba162d89e91bff3bb74acfbeead8dfdf564))
* **web:** Harden graph node card interactions ([62c6149](https://github.com/dunay2/dvt/commit/62c6149afa2f456048f338655cd748a147b2838c))
* **web:** Harden graph node card visual contract ([8ab3076](https://github.com/dunay2/dvt/commit/8ab3076a89906eea3a1343f546dd4eecb0b5b082))
* **web:** Invalidate stale Canvas autosaves after imports ([3e6aaff](https://github.com/dunay2/dvt/commit/3e6aaffbab57084f6b9ac29ce5289ba94f7faa58))
* **web:** Invalidate stale Canvas autosaves after imports ([e4f8a9f](https://github.com/dunay2/dvt/commit/e4f8a9fbda270a13e1df3a7929909f8a86308598))
* **web:** Keep canvas context menu open after pointer echo ([9ae6601](https://github.com/dunay2/dvt/commit/9ae6601e120d551f4020cd05878690c734b8b0cb))
* **web:** Keep canvas context menu open after pointer echo ([495e77d](https://github.com/dunay2/dvt/commit/495e77d468fd1aeae855b9f5f801b527e8b8fc6d))
* **web:** Keep Canvas context menu open after right click ([9e4bc60](https://github.com/dunay2/dvt/commit/9e4bc60ec05a9d6ee48146d4c109a1520df06f14))
* **web:** Keep Canvas context menu open after right click ([e27d7e4](https://github.com/dunay2/dvt/commit/e27d7e403e3ebf62bd187c92e227efe7a45cc143))
* **web:** Keep Canvas context menu open through browser echo ([f427189](https://github.com/dunay2/dvt/commit/f427189834a44ad28962a8870c306895a1944642))
* **web:** Keep Canvas context menu open through browser echo ([7895376](https://github.com/dunay2/dvt/commit/7895376724dd066842e790bf08c25def7256d1af))
* **web:** Keep Canvas node toolbar visible ([d4447f8](https://github.com/dunay2/dvt/commit/d4447f83d2133bc52396c1d9f9abcf3a29df4e6a))
* **web:** Keep Canvas source import in add catalog ([089ec16](https://github.com/dunay2/dvt/commit/089ec1688b1fe4003d3e85ae3dc5425ed71c29f3))
* **web:** Label Canvas readiness blockers ([5381d19](https://github.com/dunay2/dvt/commit/5381d19a7506f7e6d88aa44f6ffd12a0ea045d7a))
* **web:** Label Canvas readiness blockers ([7f0750b](https://github.com/dunay2/dvt/commit/7f0750bbbe2925e6aef9067e36d8b00e0ef7e57f))
* **web:** Make Canvas operations drawer actionable ([c66b488](https://github.com/dunay2/dvt/commit/c66b4889197d1e49b7ae40c4ed3a6f4bc89fe901))
* **web:** Make Canvas operations drawer actionable ([aac787e](https://github.com/dunay2/dvt/commit/aac787ef70ac7e97e65679ffcfb1d97b551552c1))
* **web:** Move project commands out of canvas menu ([ad519fc](https://github.com/dunay2/dvt/commit/ad519fce99f09907ab3be7b210d1c189c04f6c4d))
* **web:** Name Canvas preview commands by intent ([c079982](https://github.com/dunay2/dvt/commit/c07998292271602ec9510314aa8e06bdde00ab07))
* **web:** Name Canvas preview commands by intent ([61487fc](https://github.com/dunay2/dvt/commit/61487fc3d15b00d15b2b0dc444af97cb63b3eb11))
* **web:** Open node workbench only from node context ([6c43bc0](https://github.com/dunay2/dvt/commit/6c43bc0c2e78dd0dc250d1b95d67fa1a7523f419))
* **web:** Open node workbench only from node context ([6af1c15](https://github.com/dunay2/dvt/commit/6af1c15116d5a70642bf8e1007bbd91effa6187f))
* **web:** Open operations drawer for Canvas preview E2E ([cf609e8](https://github.com/dunay2/dvt/commit/cf609e8d356b853ed55c2dca9790c8c0df819881))
* **web:** Preserve Canvas browser echo flow ([752bbb7](https://github.com/dunay2/dvt/commit/752bbb7ee40527c7962960ba012ebceb3133aa07))
* **web:** Preserve Canvas source imports across autosave races ([468e0dc](https://github.com/dunay2/dvt/commit/468e0dc919f5c9b42fae6994b4d22bb5dcdf85ab))
* **web:** Preserve Canvas source imports across autosave races ([51eaf21](https://github.com/dunay2/dvt/commit/51eaf2136835cf9f9b21de35e67dc1d1f7dd3718))
* **web:** Preserve Canvas workbench drafts across sections ([f50fdec](https://github.com/dunay2/dvt/commit/f50fdec9753cb9d06cf4b6a1f4fea4c78b1d48d3))
* **web:** Preserve Canvas workbench drafts across sections ([244f3dd](https://github.com/dunay2/dvt/commit/244f3dd3b892fb066511e4bf5561d34d6caf8924))
* **web:** Preserve warning graph node card status ([83324f5](https://github.com/dunay2/dvt/commit/83324f53dadc86d2306cbbf0d86a91b788be9458))
* **web:** Preserve warning graph node card status ([51019d9](https://github.com/dunay2/dvt/commit/51019d9dccbded62b8fdeac335b17d986b594d28))
* **web:** Project transform input columns in node workbench ([b31b506](https://github.com/dunay2/dvt/commit/b31b506695f10da72746bdbe4892a359a0ec77cf))
* **web:** Project transform input columns in node workbench ([d2daa3c](https://github.com/dunay2/dvt/commit/d2daa3c77dde62026f03de8f036806c68c762bf1))
* **web:** Read DBT relationship test arguments ([8241089](https://github.com/dunay2/dvt/commit/8241089ac9298508a0973b58d210063ee354f107))
* **web:** Reconcile canvas workbench ownership ([4c73e76](https://github.com/dunay2/dvt/commit/4c73e76eccf18a369c6bbc2c3730c74ea107db71))
* **web:** Reconcile canvas workbench ownership ([432aa44](https://github.com/dunay2/dvt/commit/432aa4412d862cc90ca3e73d6360b09ffc02b620))
* **web:** Register Canvas preview drawer helper manifest ([b7c2a0b](https://github.com/dunay2/dvt/commit/b7c2a0bd66843ba27de2aa229cda9ac1d452abd6))
* **web:** Restore Canvas editing after import invalidation ([c044d82](https://github.com/dunay2/dvt/commit/c044d8297d49e833c091426abb71a5218691ad6d))
* **web:** Retire ambiguous Canvas plan copy ([5239adb](https://github.com/dunay2/dvt/commit/5239adbaae3e8c78c4b251503bc0b394ab01f5af))
* **web:** Retire ambiguous Canvas plan copy ([4249253](https://github.com/dunay2/dvt/commit/4249253c25b48b73ae3d3c39ff2cbe79d393415d))
* **web:** Retire Canvas graph tab state ([d4e19a9](https://github.com/dunay2/dvt/commit/d4e19a9627b5a43e351be03194a32ff41b33bbf2))
* **web:** Retire Canvas graph tab state ([068b456](https://github.com/dunay2/dvt/commit/068b45628c3f977ab1efaabbf7f0867db19c0403))
* **web:** Retire Canvas workbench tabs and plan copy drift ([079145f](https://github.com/dunay2/dvt/commit/079145f4220479f1d9c3343309e548a45a698b77))
* **web:** Retire Canvas workbench tabs and plan copy drift ([a44d050](https://github.com/dunay2/dvt/commit/a44d0509e0c3c7a74978b7a2c98af6c436f635a1))
* **web:** Reuse Canvas context menu rail owner ([92cf896](https://github.com/dunay2/dvt/commit/92cf896d2c72da530b4b40feb457562797d53117))
* **web:** Route canvas validation through operational drawer ([7f0c5bc](https://github.com/dunay2/dvt/commit/7f0c5bcc0036f261f178a9428d61a04711a5c0cd))
* **web:** Route canvas validation through operational drawer ([10d5808](https://github.com/dunay2/dvt/commit/10d58089e383e570593821c9ee74645f56c34d2d))
* **web:** Scope Canvas node workbench authoring by section ([9a5a9d6](https://github.com/dunay2/dvt/commit/9a5a9d620c6fb9b3f4ae19685b9ee22a86285b69))
* **web:** Scope Canvas node workbench authoring by section ([30885c6](https://github.com/dunay2/dvt/commit/30885c6f35dfa8d066703fa80e6606c8077f80f2))
* **web:** Show connected dbt tests in node workbench ([e7d1877](https://github.com/dunay2/dvt/commit/e7d187786ab2d892afe30bdb950a7a96b900aa00))
* **web:** Show connected dbt tests in node workbench ([b5b21c9](https://github.com/dunay2/dvt/commit/b5b21c9559d9886af5df5f5f0ffe68acb530ca34))
* **web:** Show DBT relationship test targets ([3932362](https://github.com/dunay2/dvt/commit/3932362bc33be9f29ca0ab466a1c40a16120f422))
* **web:** Show DBT relationship test targets ([b5adb66](https://github.com/dunay2/dvt/commit/b5adb665793ee1c951f86a46d9af240f4af9212d))
* **web:** Stabilize Canvas live source import proof ([983a9ee](https://github.com/dunay2/dvt/commit/983a9eed3c53c22e5a183fc7db69be3b310834a3))
* **web:** Stabilize Canvas live source import proof ([2f59bb5](https://github.com/dunay2/dvt/commit/2f59bb5171002b63241b8a59e013cced20a4e46f))
* **web:** Use Canvas spatial add grammar ([5e8bf5c](https://github.com/dunay2/dvt/commit/5e8bf5ca29ddc760b9c9f3722daf26b4725cb3d7))
* **web:** Use Canvas spatial add grammar ([a42581a](https://github.com/dunay2/dvt/commit/a42581aadd7066c1881fc331b5666a6001b77efa))

## 1.0.0 (2026-06-25)


### Features

* **ci:** Add DB-first architecture fitness gap query ([22ea100](https://github.com/dunay2/dvt/commit/22ea10060ffca3aade1e71519105d2bb96463311))
* **ci:** Add DB-first architecture fitness scan ([c05be9e](https://github.com/dunay2/dvt/commit/c05be9e30fb109a41913084b7c6481f3860569cb))
* **ci:** Add DB-first component architecture fitness scan ([abc4912](https://github.com/dunay2/dvt/commit/abc49128141a952ddd0b1112c848fce43ed1750c))
* **ci:** Record governance refresh runs in Planning DB ([62e024a](https://github.com/dunay2/dvt/commit/62e024aa3c41ff96c02544ea3c7c593f7946bdd5))
* **ci:** Record governance refresh runs in Planning DB ([335a847](https://github.com/dunay2/dvt/commit/335a847a46461b9d4986f80508380b53b4e2ad34))
* **docs:** Add DB-first frontend component overlay ([8ad5856](https://github.com/dunay2/dvt/commit/8ad58561571434e493eb7e3e43cbdd7f055cf4ed))
* **docs:** Add DB-first frontend component overlay ([5631bf6](https://github.com/dunay2/dvt/commit/5631bf69264e544ed60a06ff7af032e216ee5fe9))
* **docs:** Add Planning DB code symbol integrity rails ([99c18fc](https://github.com/dunay2/dvt/commit/99c18fcb648d5492f65969c7ff15b63546b4bc13))
* **docs:** Add Planning DB component integrity rails ([5583dcb](https://github.com/dunay2/dvt/commit/5583dcb6d1a4e83687bd759b9616101dd4225efc))
* **docs:** Add Planning DB observability evidence rail ([22db4a8](https://github.com/dunay2/dvt/commit/22db4a80a67382cf11537f0c6f32e5d06a1f96e0))
* **docs:** Map CI governance scripts and Web Canvas test components ([1daf320](https://github.com/dunay2/dvt/commit/1daf320519cb4f99743e583bb340ce38cabea935))
* **docs:** Map CI governance scripts and Web Canvas test components ([3b55276](https://github.com/dunay2/dvt/commit/3b5527696f08083b5e0a36ee1aa16328a0aa4c83))
* **docs:** Map Web Canvas leaf components in Planning DB ([4366cdc](https://github.com/dunay2/dvt/commit/4366cdcf2992c2d0ed0620248100b6face2712d9))
* **docs:** Map Web Canvas leaf components in Planning DB ([e80696f](https://github.com/dunay2/dvt/commit/e80696f0df76615a98aa241fbe19a9c7f6c66ba3))
* **docs:** Map Web Canvas modularized test leaves ([caafd7d](https://github.com/dunay2/dvt/commit/caafd7d08a5ea672c27f60641aaf5b64c703e5a8))
* **docs:** Map Web Canvas modularized test leaves ([dbbaa44](https://github.com/dunay2/dvt/commit/dbbaa440f413fbc5e0b72293c36e021a9774e625))
* **docs:** Map Web Canvas source import frame leaves ([0876175](https://github.com/dunay2/dvt/commit/0876175dec9bb5538f341626fe7eb3d289ee4177))
* **docs:** Map Web Canvas source import frame leaves ([32cc164](https://github.com/dunay2/dvt/commit/32cc164330db74b21e63b778b92d6bd3bb843dc6))
* **docs:** Map Web root filesystem components ([561cde3](https://github.com/dunay2/dvt/commit/561cde33007b457e9bb4e7492d51859b142e96c4))
* **docs:** Map Web root filesystem components ([6aa71f4](https://github.com/dunay2/dvt/commit/6aa71f41c19ef747d6478a4d98e539e112285f37))
* **docs:** Reconcile Web Canvas parallel test drift ([65e3f79](https://github.com/dunay2/dvt/commit/65e3f790ae1110a1960e6f0a67c20121b7d22f37))
* **docs:** Reconcile Web Canvas parallel test drift ([c10a8b9](https://github.com/dunay2/dvt/commit/c10a8b96001c84c3e5a51c69655eca00a6cb1305))
* **planner:** Add architecture contract and port rails ([66bda64](https://github.com/dunay2/dvt/commit/66bda64ff6776909638ef44821dada212cb70bdd))
* **planner:** Add architecture contract and port rails ([02fca09](https://github.com/dunay2/dvt/commit/02fca0947537d2f63df7bea748b37393f72d5d87))
* **planner:** Add component profile query ([26a5156](https://github.com/dunay2/dvt/commit/26a51564535f65824a2caedfc803e2778dd91855))
* **planner:** Add DB component roadmap query ([ccec706](https://github.com/dunay2/dvt/commit/ccec706803f1ea196dc60aa67efd280ac770b040))
* **planner:** Add DB component roadmap query ([a4f7662](https://github.com/dunay2/dvt/commit/a4f76627bde66999c86af40338d5ebafec44d39c))
* **planner:** Add DB documentation panel query ([66e2256](https://github.com/dunay2/dvt/commit/66e2256a3d42cadd83d3f98ea19f99d0fca5c5b3))
* **planner:** Add DB documentation panel query ([59a766a](https://github.com/dunay2/dvt/commit/59a766ad1790ce23c32523643b29a33f3bef7a80))
* **planner:** Add DB-first documentation lifecycle query ([0ee634f](https://github.com/dunay2/dvt/commit/0ee634f5ac6f5e2b1155beb16a5c66776857b18a))
* **planner:** Add DB-first documentation lifecycle query ([4a409ea](https://github.com/dunay2/dvt/commit/4a409ea46a4f53acad8eb871769a487a60843ca4))
* **planner:** Add DB-first Fowler analysis work queue ([26fbda4](https://github.com/dunay2/dvt/commit/26fbda4709d51b579e2d13a1933396ab867eacda))
* **planner:** Add DB-first Fowler analysis work queue ([e5f692f](https://github.com/dunay2/dvt/commit/e5f692fc56717cd515e53cf019150bd667ac777b))
* **planner:** Add Fowler analysis duplicate intent queries ([560979f](https://github.com/dunay2/dvt/commit/560979f6058587b95d650ffa3e790c3ff04a6240))
* **planner:** Add Fowler analysis retirement rails ([6d01e54](https://github.com/dunay2/dvt/commit/6d01e543489e42b181aec9800780a89e7d7f9fe2))
* **planner:** Add Fowler analysis retirement rails ([a761202](https://github.com/dunay2/dvt/commit/a7612021b1e2a677797b8f84f25632334d0a1335))
* **planner:** Add governed component reparent rail ([d13fd9c](https://github.com/dunay2/dvt/commit/d13fd9c53b03249e2055a3ba67ae5b71f02096cf))
* **planner:** Add governed component reparent rail ([7bc1998](https://github.com/dunay2/dvt/commit/7bc19985beda04b726cc6db6a9df5c606c8cbb1b))
* **web:** Add contextual Canvas graph surfaces ([8922767](https://github.com/dunay2/dvt/commit/8922767d0c022a174e9134809fe41c0281f09a32))
* **web:** Add contextual Canvas graph surfaces ([bc506b1](https://github.com/dunay2/dvt/commit/bc506b188e507d10c41c1cd80ce45616f510a3ee))
* **web:** Add contextual canvas project and settings commands ([36a806e](https://github.com/dunay2/dvt/commit/36a806e77bc1eda277a16190ac0f4d71fa76bf28))
* **web:** Add contextual canvas project and settings commands ([a719c81](https://github.com/dunay2/dvt/commit/a719c8110af8e2151995f573040ddccb0462f9e1))
* **web:** Add contextual source import catalog view ([48d07f0](https://github.com/dunay2/dvt/commit/48d07f0f91566642266c3b73549207748bded802))
* **web:** Add contextual source import catalog view ([935a6cc](https://github.com/dunay2/dvt/commit/935a6cc583530cc9a970a753df86d76d2fb28eae))
* **web:** Add DVT transform column selection ([567d965](https://github.com/dunay2/dvt/commit/567d9653566e1c25a2ff82aee6eb0f84043dbebb))
* **web:** Add DVT transform column selection ([7d954d1](https://github.com/dunay2/dvt/commit/7d954d1d46f69524e78bc8be9123187699b40327))
* **web:** Add professional dbt Canvas flow guide ([ad07213](https://github.com/dunay2/dvt/commit/ad0721329c9814a0969ffd31796368e03553a86c))
* **web:** Add professional dbt Canvas flow guide ([f3ccfa4](https://github.com/dunay2/dvt/commit/f3ccfa47774db7ba8ecd2e68d15549e01dd37d7c))
* **web:** Add SQL Canvas output target templates ([d1da278](https://github.com/dunay2/dvt/commit/d1da278f1f330b49a2950064405d410188f2d9d0))
* **web:** Add SQL Canvas transformation templates ([3e91ada](https://github.com/dunay2/dvt/commit/3e91ada0b8c049413d260d35bca6b99c6e5c389a))
* **web:** Add warehouse connection create and test rails ([99bf4a2](https://github.com/dunay2/dvt/commit/99bf4a27ed70d80dc09b740a0f84286236269ee7))
* **web:** Add warehouse connection create and test rails ([2dc1c63](https://github.com/dunay2/dvt/commit/2dc1c63e3a49d519cbe97191d8afead9f9413a21))
* **web:** Capture DVT destination target metadata ([3689dda](https://github.com/dunay2/dvt/commit/3689dda980a762e1eaa75abcfa2de966254cb856))
* **web:** Capture DVT destination target metadata ([457d499](https://github.com/dunay2/dvt/commit/457d4991d84f863cc86104c53508f7a1abe7c020))
* **web:** Compact node workbench tabs behind More ([bdf7b42](https://github.com/dunay2/dvt/commit/bdf7b42b13be93ff56fbcf88b39bcc764f26e82a))
* **web:** Compact node workbench tabs behind More ([7396352](https://github.com/dunay2/dvt/commit/739635276e6558e2ca0a47e1fc672bce483dc08e))
* **web:** Improve DVT Canvas authoring flow ([7332fa2](https://github.com/dunay2/dvt/commit/7332fa222b8ce0d44915746439378e1832323a07))
* **web:** Improve DVT Canvas flow guidance ([f0119ee](https://github.com/dunay2/dvt/commit/f0119ee6dc7e2ca915fa061158a6ce996cb81abf))
* **web:** Improve DVT Canvas flow guidance ([9da1d21](https://github.com/dunay2/dvt/commit/9da1d210cb4c945fa56dd4ce0030ee6e5dbd8059))
* **web:** Improve DVT Canvas inspector summaries ([d3d477a](https://github.com/dunay2/dvt/commit/d3d477ae1d447b17145a3f14030811785604e58b))
* **web:** Improve DVT Canvas source authoring flow ([2f43843](https://github.com/dunay2/dvt/commit/2f43843d7c3c271dd9c1796bbcdb861b7a753eb8))
* **web:** Make source import dialog contextual ([3518b4f](https://github.com/dunay2/dvt/commit/3518b4f3b491e7bbc1317b8c46bb7084a7380a74))
* **web:** Make source import dialog contextual ([2583da1](https://github.com/dunay2/dvt/commit/2583da11090273e34352d697d44138c09cf552b1))
* **web:** Open canvas node workbench tabs from context menus ([6d441cc](https://github.com/dunay2/dvt/commit/6d441cce8eb1465024f0a056629f9b3496565c05))
* **web:** Open canvas node workbench tabs from context menus ([a54dad3](https://github.com/dunay2/dvt/commit/a54dad3effad9f751e1c3508491393a227699f64))
* **web:** Open contextual node workbench from canvas nodes ([9fa1953](https://github.com/dunay2/dvt/commit/9fa19534c446eac06641adb2735b8f178608284e))
* **web:** Open contextual node workbench from canvas nodes ([82bd4ab](https://github.com/dunay2/dvt/commit/82bd4ab564c0e09f9381f7ec84681ad98413e021))
* **web:** Open project code from canvas context ([7570d33](https://github.com/dunay2/dvt/commit/7570d3330dcc4b98394ab2f942ee0227aa1068af))
* **web:** Open project code from canvas context ([3846135](https://github.com/dunay2/dvt/commit/38461354bf83a9e87f1a1850d42482be730dcee3))


### Bug Fixes

* **ci:** Avoid indexing changed-file rail guard tests ([912032c](https://github.com/dunay2/dvt/commit/912032c57b32f5777cb1d469da8cc6cdb20e5b1b))
* **ci:** Classify nested planning DB query scripts ([4beaa26](https://github.com/dunay2/dvt/commit/4beaa263ab065b640194f3a3d28eeee7de01ad94))
* **ci:** Classify Planning DB query test helpers ([c66de1c](https://github.com/dunay2/dvt/commit/c66de1c1fb4f56ca2d83698aa64fe04c68e99ac6))
* **ci:** Classify policy validation command files ([ffe4d0e](https://github.com/dunay2/dvt/commit/ffe4d0e77f39906f02a0119033a96c062fb8c167))
* **ci:** Complete bottom drawer manifest fields ([cb7a727](https://github.com/dunay2/dvt/commit/cb7a727e6eabb4395221c6304fa4acdfc9dbfc6b))
* **ci:** Exclude non-operational sources from architecture fitness scan ([25caa05](https://github.com/dunay2/dvt/commit/25caa0587888a087d03cbf2d658aed5f0a2e94cf))
* **ci:** Expose changed-file rails to Planning DB ([ce08e37](https://github.com/dunay2/dvt/commit/ce08e37c377775869bfbc09df3610e18bf8d5104))
* **ci:** Keep rail overlays out of feature manifests ([776d009](https://github.com/dunay2/dvt/commit/776d009c8707e59b9c454c6c5fb78ad6933cc2ab))
* **ci:** Let planning integrity checks finish heavy views ([f7975e3](https://github.com/dunay2/dvt/commit/f7975e338c7c057034b25e13778edf5c5fc7d4fa))
* **ci:** Partition contracts package governance test ([15e4224](https://github.com/dunay2/dvt/commit/15e42249513d6f9a3c5bea49e5fdb89b5bba35cd))
* **ci:** Prepare governance inventory before Planning DB integrity ([9ca6c6e](https://github.com/dunay2/dvt/commit/9ca6c6e646e9a70528a6741da602243c14d1cb40))
* **ci:** Retire phantom governance helper components ([b46ee34](https://github.com/dunay2/dvt/commit/b46ee34adcda64bcc19f278c87d4e7ad0e71fa49))
* **ci:** Retire phantom policy validation split components ([f14089f](https://github.com/dunay2/dvt/commit/f14089ffa3958f6c9085d359e6d49e832bd4374c))
* **ci:** Retry planning DB compose startup ([3b0575b](https://github.com/dunay2/dvt/commit/3b0575bf0422f174607c6b9309bf062a5f194821))
* **ci:** Retry planning DB compose startup ([87cabb1](https://github.com/dunay2/dvt/commit/87cabb14863b019628716f1adc36a8e425c94d15))
* **ci:** Route Planning DB query shards through changed validation ([bab1034](https://github.com/dunay2/dvt/commit/bab103476e85287a25105733782c2a52da8acac7))
* **ci:** Stabilize Planning DB component integrity migration ([2ed7d02](https://github.com/dunay2/dvt/commit/2ed7d02427fc6ba7fb829e0e98f4ada4ec4e9553))
* **ci:** Trust architecture maturity in component integrity ([fa6c7bf](https://github.com/dunay2/dvt/commit/fa6c7bfa88473d2ce1d2487d189eff2a99197d8a))
* **docs:** Backfill Planning DB component authority ([eb604d2](https://github.com/dunay2/dvt/commit/eb604d2a837361789b03a455f72676957192142a))
* **docs:** Backfill Planning DB component authority ([b7a1dc8](https://github.com/dunay2/dvt/commit/b7a1dc8496329879809630faffa983a47be8bbc9))
* **docs:** Canonicalize API rail vocabulary ([3e7e5a3](https://github.com/dunay2/dvt/commit/3e7e5a3dc99075ad690039e021eeb28145508958))
* **docs:** Complete Web Canvas viewport test manifest stories ([fd7736f](https://github.com/dunay2/dvt/commit/fd7736f82b2074cd7bb0409f4424d6ef705ff433))
* **docs:** Expose surface-named gap rails ([e4d2338](https://github.com/dunay2/dvt/commit/e4d2338e435adbb3ac1949f76561454ce400cb64))
* **docs:** Keep surface rail buckets exclusive ([a0b7898](https://github.com/dunay2/dvt/commit/a0b7898ccc65800472d3ee0875a8b65bcf549783))
* **docs:** Make component ownership migration fresh safe ([14b3ef4](https://github.com/dunay2/dvt/commit/14b3ef43f97cad2f5b6130d4393dd6785886d7d7))
* **docs:** Map Planning DB rail vocabulary evidence ([44938e8](https://github.com/dunay2/dvt/commit/44938e8f14c6bc9f2165e6887d88c96e696cd869))
* **docs:** Preserve DB-local feature manifests ([c02d5e7](https://github.com/dunay2/dvt/commit/c02d5e70dcfbfbb76319c639b4ce4d4e89fd946a))
* **docs:** Reconcile canvas source import host ownership ([f6e238f](https://github.com/dunay2/dvt/commit/f6e238f6bcc19c58ca6c0cf057804995cab0efc0))
* **docs:** Reconcile canvas source import host ownership ([37b4cd5](https://github.com/dunay2/dvt/commit/37b4cd520e51e2c06bf293633a98e5b5bdb31311))
* **docs:** Reconcile Canvas test support rail sources ([eae4ff1](https://github.com/dunay2/dvt/commit/eae4ff1e70317d3243ea99a64052a15cd06dd42a))
* **docs:** Repoint bottom drawer planning DB rails ([291c83e](https://github.com/dunay2/dvt/commit/291c83e234ead9872520fc3972f2db9e1b557c3e))
* **docs:** Repoint bottom drawer planning DB rails ([56d1308](https://github.com/dunay2/dvt/commit/56d1308453df9cb1c95be3f17bf94e4e89b3960b))
* **docs:** Repoint stale Canvas test support rails ([9f48167](https://github.com/dunay2/dvt/commit/9f481674f68775d7cdebce177a57fdc6421e94c8))
* **docs:** Repoint stale local feature rail sources ([ebe7213](https://github.com/dunay2/dvt/commit/ebe7213557e1ed7e8049b99a0830042cfa123d31))
* **docs:** Restore canvas workbench manifest after refresh ([b93bc5c](https://github.com/dunay2/dvt/commit/b93bc5c3094cfc39945feabec7b63bab2484e49e))
* **docs:** Retire orphan canvas overlay rail ([7f42903](https://github.com/dunay2/dvt/commit/7f42903287d4bd4588b02aa5743d32ddc5ed91ac))
* **docs:** Stabilize Planning DB component migrations ([8b5483e](https://github.com/dunay2/dvt/commit/8b5483ea0682f3cb3d32f4395865bdae3aa9d93a))
* **docs:** Tighten gap rail baseline ([c0a4ffe](https://github.com/dunay2/dvt/commit/c0a4ffe2061c5163b11bfd7ffd7fce3607100855))
* **docs:** Use effective frontend surface links ([3191763](https://github.com/dunay2/dvt/commit/3191763a1050eb473b0bb89184a47f7cc2998c07))
* **planner:** Canonicalize Planning DB rail duplicates ([78b2008](https://github.com/dunay2/dvt/commit/78b2008b7cfd1d69d5067d5704c987c829efe362))
* **planner:** Harden component reparent validation ([e7b9e50](https://github.com/dunay2/dvt/commit/e7b9e504f07f86bc27c1e4d1a5442daf09dd4a31))
* **planner:** Keep Canvas source retirement migration fresh-db safe ([2474772](https://github.com/dunay2/dvt/commit/247477216391b0f98796cb4e46cae6726e729b84))
* **planner:** Keep component roadmap sources out of components ([10ca0fc](https://github.com/dunay2/dvt/commit/10ca0fcd4b2520f1f9fe73f2fdd1e7b437748d41))
* **planner:** Keep component roadmap sources out of components ([6e49e0e](https://github.com/dunay2/dvt/commit/6e49e0e342d11d87b6de8081cbceccecde7d839b))
* **planner:** Persist component reparent overlays ([8013260](https://github.com/dunay2/dvt/commit/80132600d5be29b9e6f6fe90fda60b17898405fe))
* **planner:** Prefer implemented rail refs in vocabulary projection ([170c259](https://github.com/dunay2/dvt/commit/170c259837a0e1f7a1d3c33a94ccd80af453fbb6))
* **planner:** Reconcile restored canvas source import rails ([0342f7d](https://github.com/dunay2/dvt/commit/0342f7d86e745e9971382be722b4f54eaf5cbe4c))
* **planner:** Reconcile stale Canvas source rail imports ([d017991](https://github.com/dunay2/dvt/commit/d0179917dc8a1f87f96127991d07eda9d7013bfa))
* **planner:** Reconcile stale local rail sources during import ([c5584da](https://github.com/dunay2/dvt/commit/c5584da122feadd14531b4db4776f5936e70851c))
* **planner:** Repair Planning DB source drift rails ([6211bd1](https://github.com/dunay2/dvt/commit/6211bd1188917e7a7fb663ae60c26e6452e2e2cd))
* **planner:** Repoint phantom retirement rail source ([19a3ce9](https://github.com/dunay2/dvt/commit/19a3ce926ad9b845238c0a17bc48ccfe9ea4c06f))
* **planner:** Retire phantom canvas source import rails ([8819d55](https://github.com/dunay2/dvt/commit/8819d550f9157d1351313f01f9308d5f7103dc46))
* **planner:** Retire source import duplicate rail ([0cf926b](https://github.com/dunay2/dvt/commit/0cf926b0488668608567da6a0d77c7b38b4f8d63))
* **web:** Add graph card runtime metrics ([cbbcf56](https://github.com/dunay2/dvt/commit/cbbcf56dd22f97e16820a226af608dc22c79d6be))
* **web:** Add graph card runtime metrics ([cb0f43f](https://github.com/dunay2/dvt/commit/cb0f43fb43f463c69573b8ad7bdbee2120a0963f))
* **web:** Address Canvas contextual menu review feedback ([77bd0c8](https://github.com/dunay2/dvt/commit/77bd0c810f2e4c20848b23fbaf309e6871a5eee1))
* **web:** Align canvas source import vocabulary ([b8e2dee](https://github.com/dunay2/dvt/commit/b8e2dee0f8a82137af98c1d6acb132933306196d))
* **web:** Align canvas source import vocabulary ([5dd7f9b](https://github.com/dunay2/dvt/commit/5dd7f9b5d2b8e37cc0070089478a1251805d2b36))
* **web:** Align source import dialog vocabulary ([ad07843](https://github.com/dunay2/dvt/commit/ad07843d450d247203f1f6dcb83e53135ffa6bfa))
* **web:** Align source import dialog vocabulary ([323e401](https://github.com/dunay2/dvt/commit/323e401b0d437a7340ddf3abcc2161fe336a0892))
* **web:** Clear optional DVT destination metadata ([5f34b4c](https://github.com/dunay2/dvt/commit/5f34b4cbe87b0eeb13c77ee3241f2c5184dd71a4))
* **web:** Consume canvas context menu pointer echo once ([4e26536](https://github.com/dunay2/dvt/commit/4e26536d3dd7577c836f42cbd7ef406e69e241bf))
* **web:** Expose source import table actions accessibly ([70e04a0](https://github.com/dunay2/dvt/commit/70e04a0a35370a1a8b6a56128da088349029fd2a))
* **web:** Expose source import table actions accessibly ([d3f9330](https://github.com/dunay2/dvt/commit/d3f9330daf66dd57ad0cbe3f3e7a2d12b4e74674))
* **web:** Hide global inspector toggle on workbench routes ([72219ce](https://github.com/dunay2/dvt/commit/72219cecdcc0a59b0b2a3c04f6fa08bf54c414e3))
* **web:** Hide global inspector toggle on workbench routes ([e9b8dfb](https://github.com/dunay2/dvt/commit/e9b8dfbb7cc71f6d6247ed0a98bab92afe711c8a))
* **web:** Host canvas context menu in shell layer ([fb67004](https://github.com/dunay2/dvt/commit/fb6700438a71b674bbf4279667b9ccd7ccfe1a3a))
* **web:** Host canvas context menu in shell layer ([90b538b](https://github.com/dunay2/dvt/commit/90b538b4e67b8e5e023e7e81fa0bfb10eed880ea))
* **web:** Improve graph card metric label contrast ([2d09cdd](https://github.com/dunay2/dvt/commit/2d09cdd80e5f12b740bd998f7e9c25e6e8de1916))
* **web:** Keep Canvas context menu close behavior intentional ([2f1b567](https://github.com/dunay2/dvt/commit/2f1b5674b56840fdfd94fb6673b6c4b3b0d21017))
* **web:** Keep canvas context menu open after right click ([aa6c5c3](https://github.com/dunay2/dvt/commit/aa6c5c3183dff00c72c253367e84128ceead09a8))
* **web:** Keep canvas context menu open after right click ([06377f3](https://github.com/dunay2/dvt/commit/06377f3cae5e5efcd2d03014a31bce6e44bcc637))
* **web:** Keep canvas context menu open after right click ([f88a370](https://github.com/dunay2/dvt/commit/f88a370aba2f2599aa6dc86f2837c7334a494007))
* **web:** Keep canvas context menu open after right-click ([0828308](https://github.com/dunay2/dvt/commit/082830852354cb3cdcd2779f2bb6e3b4fce3fe00))
* **web:** Keep canvas context menu open after right-click ([d9fc92e](https://github.com/dunay2/dvt/commit/d9fc92ee70a5a2dec42f235cdaa44a5041d74666))
* **web:** Keep canvas context menu open on right click ([92c402e](https://github.com/dunay2/dvt/commit/92c402e19f9d0b651be943baa963a3bf983d61b4))
* **web:** Keep Canvas context menu open through pointer echo ([84215bb](https://github.com/dunay2/dvt/commit/84215bbcf1b2ff981cf7e6b75fc1a73d2b803148))
* **web:** Keep Canvas context menu open through pointer echo ([a37397b](https://github.com/dunay2/dvt/commit/a37397bc9da11ca191705ce9c2ca61aabc23deed))
* **web:** Keep canvas context menu source import clickable ([ae52c9d](https://github.com/dunay2/dvt/commit/ae52c9d8e4c79fbac1e079efc21bbedaab874cf4))
* **web:** Keep canvas context menu source import clickable ([b0b36fc](https://github.com/dunay2/dvt/commit/b0b36fc069f6ce14f58f724180489671117eef1f))
* **web:** Keep canvas context menu stable ([2007de9](https://github.com/dunay2/dvt/commit/2007de913a1518a316e91b7c86896bac96a47f2c))
* **web:** Keep canvas context menu stable ([51fb1ce](https://github.com/dunay2/dvt/commit/51fb1ce4c237a5886327a012e60ef3f1f64e75ed))
* **web:** Keep Canvas global menu registrars contextual ([2eb84c9](https://github.com/dunay2/dvt/commit/2eb84c9cdf386509ca3fe538a7621600a8f00e02))
* **web:** Keep DVT node card runtime metrics ([1bfe57e](https://github.com/dunay2/dvt/commit/1bfe57ee5c3c9f06e3d9b5fa24bb5011f2b29f33))
* **web:** Keep DVT node card runtime metrics ([701cbd1](https://github.com/dunay2/dvt/commit/701cbd1155a3cfedd49f9e49d222f38d84ab65ee))
* **web:** Keep DVT source creation in canvas menu ([e1a6efa](https://github.com/dunay2/dvt/commit/e1a6efa1fa44de3206e78b25f60e90dba7d7b7c2))
* **web:** Keep execution node selection independent of graph edits ([8481efd](https://github.com/dunay2/dvt/commit/8481efd7dcdadbf2a6824868404268b72e573bb9))
* **web:** Keep execution node selection independent of graph edits ([7bc8aba](https://github.com/dunay2/dvt/commit/7bc8aba08a7a5cb37924d38579de84dd6a5b99ca))
* **web:** Keep node workbench contextual ([874a4b7](https://github.com/dunay2/dvt/commit/874a4b706fcb33d76e2ec065fa0aa9e328612710))
* **web:** Keep node workbench contextual ([9e580c0](https://github.com/dunay2/dvt/commit/9e580c0b56fc924c4ebdceb209837717a1ca53b7))
* **web:** Keep node workbench contextual on canvas load ([eb7a23e](https://github.com/dunay2/dvt/commit/eb7a23e1f3f204f87a4a596cb7c719f1b4832c82))
* **web:** Keep node workbench contextual on canvas load ([f6a62ee](https://github.com/dunay2/dvt/commit/f6a62ee76826034ba16d22fd61f13019c3122ffd))
* **web:** Keep pending canvas autosaves visible ([1497f53](https://github.com/dunay2/dvt/commit/1497f5335989a448e98890ebe04b4c5710db1138))
* **web:** Let empty canvas context gestures reach graph ([dc416ea](https://github.com/dunay2/dvt/commit/dc416ead315ca6c7b423b4f8d3d8856a279e5953))
* **web:** Let empty canvas context gestures reach graph ([397787b](https://github.com/dunay2/dvt/commit/397787b5ed20f3189c0718e142094a20906edd5a))
* **web:** Limit canvas vocabulary surfaces ([14a5577](https://github.com/dunay2/dvt/commit/14a55774d5f5e800c5e91ded2167e72a2213a9ba))
* **web:** Make Canvas shell responsive ([cd51ede](https://github.com/dunay2/dvt/commit/cd51ede1daa16129028df91b1cda0098e7f58375))
* **web:** Make Canvas shell responsive ([67e1085](https://github.com/dunay2/dvt/commit/67e1085459a8af77bbc0b239b725c0991c43cbcd))
* **web:** Make operational drawer DB rails reproducible ([3953750](https://github.com/dunay2/dvt/commit/395375045bd1176ad5b6a31c33519de7d942bcb4))
* **web:** Map Artifacts workbench component rails ([1e50bde](https://github.com/dunay2/dvt/commit/1e50bde5e7fc5204c7e555251ab82be5451213d8))
* **web:** Map Templates workbench component rails ([72397cc](https://github.com/dunay2/dvt/commit/72397cc2d05403eae06d8010eaf90aaf9ddcd90e))
* **web:** Move active canvas identity to shell context ([0752090](https://github.com/dunay2/dvt/commit/075209074d8715d850e5cd82fc81d555bcedbb98))
* **web:** Move active canvas identity to shell context ([811f720](https://github.com/dunay2/dvt/commit/811f7206cbe81653d566d4abbccc546d32924a80))
* **web:** Place source imports from canvas context ([7386223](https://github.com/dunay2/dvt/commit/7386223087094003ba456d5695a87974f4f3adbc))
* **web:** Project DBT test metadata into node workbench ([c91ff7c](https://github.com/dunay2/dvt/commit/c91ff7c4dd73b6c32af7a209e00f743adb699544))
* **web:** Project DBT test metadata into node workbench ([867f2cb](https://github.com/dunay2/dvt/commit/867f2cb55b9b674a86fb47d28ceb59591e7d4d35))
* **web:** Reapply repeated canvas workbench tab requests ([3c063a8](https://github.com/dunay2/dvt/commit/3c063a89108f6394eca76e639bab7c28cba31f2d))
* **web:** Redirect retired canvas workbench links ([1c58b5c](https://github.com/dunay2/dvt/commit/1c58b5c1218b41e638e224c6a6dc30839b51f5ce))
* **web:** Register canvas operational drawer contribution ([a5e9ee7](https://github.com/dunay2/dvt/commit/a5e9ee7ba2b7611360e676141781a55c4c9d5c52))
* **web:** Register canvas operational drawer contribution ([c845fa3](https://github.com/dunay2/dvt/commit/c845fa3febb1e4fbe04f339b23923b6ba31a704d))
* **web:** Remove duplicate Canvas source menu action ([e932ae6](https://github.com/dunay2/dvt/commit/e932ae658f5b66d014afb0503375bf67cf001db0))
* **web:** Remove duplicate Canvas source menu action ([4b4f503](https://github.com/dunay2/dvt/commit/4b4f5038ff544207f8da8afa53d9640a0abe2776))
* **web:** Remove unbacked node context menu actions ([05cd95a](https://github.com/dunay2/dvt/commit/05cd95a4eb9ac082999966618661d6e05761c833))
* **web:** Remove unbacked node context menu actions ([24f4415](https://github.com/dunay2/dvt/commit/24f44159507075ca6b421c561b5672b353e622fa))
* **web:** Request source columns by default ([745f157](https://github.com/dunay2/dvt/commit/745f1573a62835f2d5eb8cc234ebc68e7aec27a7))
* **web:** Request source columns by default ([481ff7f](https://github.com/dunay2/dvt/commit/481ff7f2a674ed08e867094c72d4a9fb18cab200))
* **web:** Restore Templates view ownership header ([91165e3](https://github.com/dunay2/dvt/commit/91165e3318ebb8d80bb6075c917a7a911393fb14))
* **web:** Restore Templates view ownership header ([be76467](https://github.com/dunay2/dvt/commit/be764674d3c7f19087cc3e8ab17a63f66ce6ca82))
* **web:** Retire duplicate context menu feature rail ([f8d0e90](https://github.com/dunay2/dvt/commit/f8d0e90cac5f5dcd93e12822b8eb2f29345be64b))
* **web:** Retire legacy Canvas toolbar surface ([dc71069](https://github.com/dunay2/dvt/commit/dc710691c28a8911e7d6aa1f93362f9ec8993ae4))
* **web:** Retire legacy Canvas toolbar surface ([06dc289](https://github.com/dunay2/dvt/commit/06dc2895ef9a536ea7aa7f4d107a3796086f6cd8))
* **web:** Retire neutral canvas graph status overlays ([1908df3](https://github.com/dunay2/dvt/commit/1908df3ecedcf9a2e58409373f67de1086f249c1))
* **web:** Retire neutral canvas graph status overlays ([5791a22](https://github.com/dunay2/dvt/commit/5791a2240940bd2867c04fb799a8cf90ccfa7121))
* **web:** Scope canvas card strategies by active runtime ([6359bde](https://github.com/dunay2/dvt/commit/6359bde39afcdfd342b1c918e86754cf13e5f052))
* **web:** Scope canvas card strategies by active runtime ([fe06d64](https://github.com/dunay2/dvt/commit/fe06d6403f162c630d69a9b0392ebd44499dfb03))
* **web:** Scope dbt Canvas guide to connected path ([11973c9](https://github.com/dunay2/dvt/commit/11973c99894bceeb417283382e0df9219bafaaaf))
* **web:** Scope DVT flow guide to active graph viewport ([6166e6d](https://github.com/dunay2/dvt/commit/6166e6da9b8a7c2ded0f2a434b172ad850b996a1))
* **web:** Show graph card metric labels ([ca1241b](https://github.com/dunay2/dvt/commit/ca1241b5de6050c47d31c4a78adead118eda3c62))
* **web:** Show graph card metric labels ([1bccec0](https://github.com/dunay2/dvt/commit/1bccec0e343e2273f52f904a944bfc5a53933bb3))
* **web:** Stabilize canvas context menu primitives ([4acb5c6](https://github.com/dunay2/dvt/commit/4acb5c6ae5d7f360e186ade8703f757c234ff8ff))
* **web:** Stabilize canvas context menu primitives ([d659495](https://github.com/dunay2/dvt/commit/d659495a551edfd20a64399683b9c2c3801df469))
* **web:** Stabilize canvas context source import ([f9fc074](https://github.com/dunay2/dvt/commit/f9fc074f725fdded9b14c6a7967f429f4e63d36a))
* **web:** Stabilize Canvas route guards ([4d0218a](https://github.com/dunay2/dvt/commit/4d0218a1bfd2d31aca28de7f7939809494bdf7d0))
* **web:** Stabilize Canvas route guards ([05e73b5](https://github.com/dunay2/dvt/commit/05e73b508aa0d9ad9a095c4d0b25699996fb54fe))
* **web:** Stabilize Canvas source dialog CI checks ([98076a4](https://github.com/dunay2/dvt/commit/98076a4c533c9cde97787d0695115d3ca4c21970))
* **web:** Start source import at real connections ([8984fda](https://github.com/dunay2/dvt/commit/8984fdaf55b7dad661c05f6d930c247e14dbd186))
* **web:** Start source import at real connections ([1dee8f5](https://github.com/dunay2/dvt/commit/1dee8f5f4916ab9db8060189f32bea7bcfcfc4e1))
* **web:** Type monitoring contribution run status ([ac75c47](https://github.com/dunay2/dvt/commit/ac75c4752a0aa6a299ef2f56cc8c15abb923d182))
* **web:** Use linear warehouse connection id normalization ([0f9dc02](https://github.com/dunay2/dvt/commit/0f9dc02591fe20be86e40f9ea32c4614f59bda6a))


### Performance Improvements

* **ci:** Bound rail vocabulary dashboard rollups ([96be538](https://github.com/dunay2/dvt/commit/96be538af7ffacef9cd0951b51328f9b529b179f))
* **ci:** Bound rail vocabulary dashboard rollups ([963f63e](https://github.com/dunay2/dvt/commit/963f63e4dad01cb091c41cc43c8b0a46605c01a7))
* **ci:** Materialize code symbol duplicate query inputs ([56e5c16](https://github.com/dunay2/dvt/commit/56e5c16958195fff4c30c7940d3a14dc9f14748d))
* **ci:** Materialize code symbol duplicate query inputs ([83a8300](https://github.com/dunay2/dvt/commit/83a830041020ad00dc23adc95cbd3faa95826e26))
* **docs:** Accelerate Planning DB component profile reads ([c563dd4](https://github.com/dunay2/dvt/commit/c563dd47481e6bee86e405d4e8735021d2014d9d))
* **docs:** Accelerate Planning DB component profile reads ([c44f80c](https://github.com/dunay2/dvt/commit/c44f80c5ad9cb569d15d47acf26127fec890b0ff))
* **docs:** Materialize component drift rule evaluations ([12d2ba9](https://github.com/dunay2/dvt/commit/12d2ba9c060bdbb1d56c61aa3a360372aa767ccc))
* **docs:** Materialize component drift rule evaluations ([fe205ef](https://github.com/dunay2/dvt/commit/fe205ef91d2911ffce88a5e926ebbc1c7fedf974))
* **docs:** Materialize component ownership integrity reads ([d1dd530](https://github.com/dunay2/dvt/commit/d1dd53033f5859afbd4a0481f12d0c6ff984bffa))
* **docs:** Materialize component ownership integrity reads ([7504e68](https://github.com/dunay2/dvt/commit/7504e687fc77fc9f00b15af05844b2ada4265f07))
* **docs:** Speed feature mechanization symbol lookup ([3a0771c](https://github.com/dunay2/dvt/commit/3a0771cf4c11295ba66f8763000753a4906a0d1b))
* **docs:** Speed feature mechanization symbol lookup ([dd216f5](https://github.com/dunay2/dvt/commit/dd216f54bf7a0d7f132449ef5b53ea6d0f4b0526))
* **docs:** Speed up component integrity path coverage ([7603e1d](https://github.com/dunay2/dvt/commit/7603e1df8d1856227ed8e94f25878c53ba22f42b))
* **docs:** Speed up component integrity path coverage ([ffb2ada](https://github.com/dunay2/dvt/commit/ffb2ada6f5bea06f0cdaa2c877edee273038eb9a))

## [5.32.2](https://github.com/dunay2/dvt/compare/v5.32.1...v5.32.2) (2026-06-03)


### Bug Fixes

* **docs:** Ignore stale knowledge-action headings ([#1448](https://github.com/dunay2/dvt/issues/1448)) ([04a17ca](https://github.com/dunay2/dvt/commit/04a17cafe9ba6f2651f7535b1af32e677267a1b9))

## [5.32.1](https://github.com/dunay2/dvt/compare/v5.32.0...v5.32.1) (2026-06-03)


### Bug Fixes

* **docs:** Ignore declarative knowledge-action bullets ([#1445](https://github.com/dunay2/dvt/issues/1445)) ([b9b3c2f](https://github.com/dunay2/dvt/commit/b9b3c2f2a579289ec34ce32cec2e0a94f6f97df5))

## [5.32.0](https://github.com/dunay2/dvt/compare/v5.31.0...v5.32.0) (2026-06-03)


### Features

* **api:** Expose run diagnostics pointers ([8b0f625](https://github.com/dunay2/dvt/commit/8b0f6253301ebea190cee6f03d40a5839bbab9fc))
* **docs:** Add DB-first AI project context query ([d55142c](https://github.com/dunay2/dvt/commit/d55142c99d804722a4327b380febb3f3dbc26054))
* **docs:** Add DB-first AI project context query ([04ff4d5](https://github.com/dunay2/dvt/commit/04ff4d5b22291ec1658f16496af7f967b687b515))
* **planner:** Add AI creation intent rail preflight ([09f807b](https://github.com/dunay2/dvt/commit/09f807bc3b0bcad0197b07e47d55bc58945d6abf))
* **planner:** Add DB-first command query rail catalog ([d878b5c](https://github.com/dunay2/dvt/commit/d878b5ca0e109c78f0be913289a48405ec37132b))
* **planner:** Add DB-first command query rail catalog ([ada2471](https://github.com/dunay2/dvt/commit/ada2471e19dfbaad8419287df86f49204cc63f28))
* **web:** Add canvas guide preference and front inventory ([cb8d568](https://github.com/dunay2/dvt/commit/cb8d568b1c0c921d3bf29f4b3a9671010a9f62b4))
* **web:** Add DB-first workspace plugin catalog ([#1405](https://github.com/dunay2/dvt/issues/1405)) ([ca4205b](https://github.com/dunay2/dvt/commit/ca4205b836be76f3a5bc91f9cc487ee9243132e2))
* **web:** Hard-cut cost attribution UI authority ([#1401](https://github.com/dunay2/dvt/issues/1401)) ([af07598](https://github.com/dunay2/dvt/commit/af07598aee1c04bfa3d39450dfde4423c3edeceb))
* **web:** Prove first run live execution ([#1440](https://github.com/dunay2/dvt/issues/1440)) ([07d6a6e](https://github.com/dunay2/dvt/commit/07d6a6e1d168a5be8b2c1cae1cc27bc83287d94c))
* **web:** Show canvas plan run readiness ([4f0ee37](https://github.com/dunay2/dvt/commit/4f0ee37e2a6664e24e1be194a3672581f00f249f))


### Bug Fixes

* **api:** Propagate run diagnostics context to observability logs ([#1441](https://github.com/dunay2/dvt/issues/1441)) ([5427309](https://github.com/dunay2/dvt/commit/542730915c2a29c1ad9d3447de718d8d6559b344))
* **state-store:** Redact sensitive archive payload fields ([#1439](https://github.com/dunay2/dvt/issues/1439)) ([7855067](https://github.com/dunay2/dvt/commit/7855067cb7debc60f524a3d4551c3471fa8b057c))
* **web:** Improve canvas authoring usability ([c469e86](https://github.com/dunay2/dvt/commit/c469e864ea349cdf45e2edecdbbc6f4fdc77d3c0))
* **web:** Integrate local Canvas usability work ([#1428](https://github.com/dunay2/dvt/issues/1428)) ([4b20411](https://github.com/dunay2/dvt/commit/4b2041116470a4e1d06302e66911c1ea8fc4c5fe))


### Performance Improvements

* **ci:** Defer governance reports to DB refresh ([#1422](https://github.com/dunay2/dvt/issues/1422)) ([f548a61](https://github.com/dunay2/dvt/commit/f548a619e68ca785e5560211d8fe503775f649b8))
* **ci:** Narrow changed verifier self-tests ([1d3cf24](https://github.com/dunay2/dvt/commit/1d3cf24d85fdd66f85339ce208419e79cff0a822))
* **ci:** Narrow changed verifier self-tests ([2864d98](https://github.com/dunay2/dvt/commit/2864d988508223ab7951ec3d4eee69c12b3c1d27))

## [5.31.0](https://github.com/dunay2/dvt/compare/v5.30.0...v5.31.0) (2026-06-01)


### Features

* **api:** Add backend warehouse source import rails ([#1390](https://github.com/dunay2/dvt/issues/1390)) ([3d21449](https://github.com/dunay2/dvt/commit/3d214490aca1e6779a4449cec2837b652ff4af6e))
* **contracts:** Extend workspace graph authoring draft ([03ad06d](https://github.com/dunay2/dvt/commit/03ad06d21ba6b88b0e1fa38539412593fdc54cb1))
* **web:** Add canvas workspace explorer ([9f6b512](https://github.com/dunay2/dvt/commit/9f6b51280080b6087b8527018fb172656e3e74d1))
* **web:** Add DVT inspector authoring controls ([#1409](https://github.com/dunay2/dvt/issues/1409)) ([542ba36](https://github.com/dunay2/dvt/commit/542ba36620a31025ab7f10302148a769f48c3ea3))
* **web:** Add product shell canvas integration ([79bb82f](https://github.com/dunay2/dvt/commit/79bb82fc83543498d764bddd09c20294d612647d))
* **web:** Add product shell canvas integration ([d914059](https://github.com/dunay2/dvt/commit/d914059380cf7b2f64bcd35c9b88dd042a65e8ad))
* **web:** Connect dbt authoring to code and run rails ([0512588](https://github.com/dunay2/dvt/commit/051258889fa75f88d638cbfcfe6b41e418696b21))
* **web:** Integrate dbt authoring stack ([4efde99](https://github.com/dunay2/dvt/commit/4efde99b7fe46b0b1b162df00d491b2a3d55637a))


### Bug Fixes

* **api:** Align source YAML keys with database collisions ([#1397](https://github.com/dunay2/dvt/issues/1397)) ([d79bb62](https://github.com/dunay2/dvt/commit/d79bb6252f442625739f336f3ca17d06f919175c))
* **api:** Grant source import and disambiguate imported source nodes ([#1394](https://github.com/dunay2/dvt/issues/1394)) ([89c245d](https://github.com/dunay2/dvt/commit/89c245d78b36b7d0af563d1d401e9b36ad6fc93a))
* **api:** Harden warehouse source import for governed catalogs ([8690db5](https://github.com/dunay2/dvt/commit/8690db589c190898ea517c356c7c5ad4e7754a00))
* **api:** Preserve dbt source metadata on warehouse import ([d85b23a](https://github.com/dunay2/dvt/commit/d85b23a3a5e6c5145804a9a4818037d80fae7e61))
* **api:** Route preview planning through compile planner ([#1387](https://github.com/dunay2/dvt/issues/1387)) ([fbfb65e](https://github.com/dunay2/dvt/commit/fbfb65e34d7ccc8548bf87de07768a5e1faa5425))
* **contracts:** Hard-cut pre-alpha execution plan schema version ([#1412](https://github.com/dunay2/dvt/issues/1412)) ([e6fe0c8](https://github.com/dunay2/dvt/commit/e6fe0c87c3499141f08e67915025ed2ba1422ab3))
* **docs:** Deduplicate component ownership claims ([#1408](https://github.com/dunay2/dvt/issues/1408)) ([ed460d3](https://github.com/dunay2/dvt/commit/ed460d3395e07a08aeb2ad18f1cf651350ad59e2))
* **docs:** Preserve normalized component invariants ([#1403](https://github.com/dunay2/dvt/issues/1403)) ([32ca3ae](https://github.com/dunay2/dvt/commit/32ca3aee15f4425927391f23ddb30c805ab1d23b))
* **docs:** Require explicit governance query refresh ([#1400](https://github.com/dunay2/dvt/issues/1400)) ([2f16461](https://github.com/dunay2/dvt/commit/2f164618e173d3f4a4083609bce133e03f24e762))
* **web:** Close dbt partial selection execution gaps ([39dbc47](https://github.com/dunay2/dvt/commit/39dbc4776c0284b478dc49821cf834b4585a4484))
* **web:** Gate source import by runtime plugin capability ([0a3feac](https://github.com/dunay2/dvt/commit/0a3feacc276145930ca303d3be3b95c06fa7da76))
* **web:** Keep canvas plan and run details aligned ([3f83ad5](https://github.com/dunay2/dvt/commit/3f83ad568286dc4a7dc3df6a0dc7767be3eb8e44))
* **web:** Make read-only canvas non-executable ([651006e](https://github.com/dunay2/dvt/commit/651006edb497a530547233360bf568228445d30a))
* **web:** Make read-only canvas non-executable ([93a2f81](https://github.com/dunay2/dvt/commit/93a2f81aaa4d4a7dc886d10cc36866b076a6e637))

## [5.30.0](https://github.com/dunay2/dvt/compare/v5.29.0...v5.30.0) (2026-05-25)


### Features

* **api:** Add workspace file save rail ([e0222ee](https://github.com/dunay2/dvt/commit/e0222ee765addd31b53e68b9d9fe36204cf60be9))
* **api:** Add workspace file save rail ([6fa8a26](https://github.com/dunay2/dvt/commit/6fa8a26d23051d22b61b26dea293ca7a5bcdc378))
* **planner:** Add real work backlog query ([38f227c](https://github.com/dunay2/dvt/commit/38f227c9e76f7bfeabec1b9ffb3b245df5a923ec))
* **web:** Add Canvas Insert palette ([d0cf581](https://github.com/dunay2/dvt/commit/d0cf581840808b9aca0d21b026bdb5b523ec9c3b))
* **web:** Integrate Canvas and planning reconciliation ([2577e40](https://github.com/dunay2/dvt/commit/2577e40763d8d7669969e76c82042c3b73bc2098))
* **web:** Prove graph workflow artifact parity ([dc22731](https://github.com/dunay2/dvt/commit/dc22731dc15b287b98fadc2ea7091621ad5d16a6))
* **web:** Show workspace project artifacts ([#1369](https://github.com/dunay2/dvt/issues/1369)) ([7cc88a5](https://github.com/dunay2/dvt/commit/7cc88a5685e2172cc181cff27da5ce7d19d29b4a))


### Bug Fixes

* **ci:** Reconcile proposal gaps and pre-push validation ([ac996a7](https://github.com/dunay2/dvt/commit/ac996a7bf58e55ea74d68caf584e696cb1d813f2))
* **ci:** Reconcile proposal gaps and pre-push validation ([4a45157](https://github.com/dunay2/dvt/commit/4a451570146730414070ecc0d0072f90c4ffb1b7))
* **ci:** Reconcile proposal gaps and pre-push validation ([2775241](https://github.com/dunay2/dvt/commit/2775241de0b1e4526598d241277ebc69ef5f2ed5))
* **planner:** Harden docs disposition queue classification ([5ef2d4b](https://github.com/dunay2/dvt/commit/5ef2d4b05c2cdeaba8e908f06b28e4a3ab98c35d))
* **planner:** Harden docs disposition queue classification ([02cab97](https://github.com/dunay2/dvt/commit/02cab97d8cb8daa5bcb03a6383652962dfd3a1e8))
* **web:** Collapse canvas workbench chrome bars ([#1371](https://github.com/dunay2/dvt/issues/1371)) ([9c88d7d](https://github.com/dunay2/dvt/commit/9c88d7df815d1c7b4c00a651c31899cbb61dd35b))

## [5.29.0](https://github.com/dunay2/dvt/compare/v5.28.0...v5.29.0) (2026-05-24)


### Features

* **api:** Add cost attribution usage summary ([#1365](https://github.com/dunay2/dvt/issues/1365)) ([5831d9f](https://github.com/dunay2/dvt/commit/5831d9f749a99b86a8bc0690ce76ce6e51a9a850))

## [5.28.0](https://github.com/dunay2/dvt/compare/v5.27.0...v5.28.0) (2026-05-23)


### Features

* **ci:** Enable default retention runtime baseline ([#1343](https://github.com/dunay2/dvt/issues/1343)) ([830069d](https://github.com/dunay2/dvt/commit/830069d75ea9dbca9308cf6a37ee722123a04a72))
* **state-store:** Add tenant configurable run event retention ([#1349](https://github.com/dunay2/dvt/issues/1349)) ([cfa9b01](https://github.com/dunay2/dvt/commit/cfa9b0138bb63f5567f1bf1962f08a47a588d64c))
* **web:** Add execution templates workbench ([06e228e](https://github.com/dunay2/dvt/commit/06e228edaef245a0e820051ecacace22f455e5d3))
* **web:** Add governed Git file history review ([#1311](https://github.com/dunay2/dvt/issues/1311)) ([5b39901](https://github.com/dunay2/dvt/commit/5b399015e90d53b311de8d4a16eb4a73a4f0527b))
* **web:** Add Monaco bundle isolation guardrails ([59a2ec7](https://github.com/dunay2/dvt/commit/59a2ec70fe8ea8db2e7f47c8ad4b9e50c4538b20))
* **web:** Add plugin capability table ([#1328](https://github.com/dunay2/dvt/issues/1328)) ([af08507](https://github.com/dunay2/dvt/commit/af08507ba20040fcc3e6941fd2ee1d35670f2224))
* **web:** Add plugin UX dock contract rails ([#1331](https://github.com/dunay2/dvt/issues/1331)) ([49c70cd](https://github.com/dunay2/dvt/commit/49c70cd6df2d3966b03a7d08afe82435b61388fa))
* **web:** Add templates Monaco preview ([75f4239](https://github.com/dunay2/dvt/commit/75f423970f56218c01f0949dc7e1472fecd38b76))
* **web:** Add workspace diff backend rail ([#1310](https://github.com/dunay2/dvt/issues/1310)) ([3bf84d3](https://github.com/dunay2/dvt/commit/3bf84d391a265ee9afd19f0037253b1a82a79d0c))
* **web:** Converge dbt graph renderer visual tokens ([#1325](https://github.com/dunay2/dvt/issues/1325)) ([2bb200e](https://github.com/dunay2/dvt/commit/2bb200e85e367cbfd7e67a3be8bb15551474dfab))
* **web:** Converge graph context panel visual tokens ([#1326](https://github.com/dunay2/dvt/issues/1326)) ([f2b8580](https://github.com/dunay2/dvt/commit/f2b8580503d3830070ceb6c5a072cfe6063aa9f7))
* **web:** Converge Monaco visual tokens ([#1327](https://github.com/dunay2/dvt/issues/1327)) ([90a8670](https://github.com/dunay2/dvt/commit/90a8670a097cb4bb0cfb15321f152f21bc677b4b))
* **web:** Converge React Flow graph visual tokens ([#1324](https://github.com/dunay2/dvt/issues/1324)) ([5b527a1](https://github.com/dunay2/dvt/commit/5b527a1a9af89433246ea38b8c57f65cfed5094e))


### Bug Fixes

* **api:** Enforce generated start-run identity shape ([62a4117](https://github.com/dunay2/dvt/commit/62a4117287dd564db3aadd708f1628abc1a95115))
* **web:** Close F-18 live log console drift ([#1339](https://github.com/dunay2/dvt/issues/1339)) ([94886a1](https://github.com/dunay2/dvt/commit/94886a12f68a6f9d0318e9851f08cf78f2a7e7df))
* **web:** Preserve route workbench body container classes ([4513502](https://github.com/dunay2/dvt/commit/4513502bd9954970b5f38afa17116aae395c298d))

## [5.27.0](https://github.com/dunay2/dvt/compare/v5.26.0...v5.27.0) (2026-05-21)


### Features

* **web:** Add Artifacts Monaco read-only viewer ([#1293](https://github.com/dunay2/dvt/issues/1293)) ([46a90f9](https://github.com/dunay2/dvt/commit/46a90f97a01fbd21085a6982c38afe1cd4051dca))
* **web:** Converge Runs dense table tokens ([d1d7896](https://github.com/dunay2/dvt/commit/d1d7896e17292c3edcbc0a9630981cf23a04e7be))
* **web:** Enable editable Code Monaco buffer ([95fbfb3](https://github.com/dunay2/dvt/commit/95fbfb32bc693b5f775bab39b824026af8220d1c))


### Bug Fixes

* **ci:** Make local prepush mechanical ([#1295](https://github.com/dunay2/dvt/issues/1295)) ([4f8b330](https://github.com/dunay2/dvt/commit/4f8b330e81481a175980467ab37948c970d2ad4e))
* **ci:** Scope planning workflow tests in changed verification ([#1296](https://github.com/dunay2/dvt/issues/1296)) ([abf294e](https://github.com/dunay2/dvt/commit/abf294e95fd17ea79ce96f5fe096b3d3ac8c6b36))
* **docs:** Classify governed doc references in planning DB ([#1299](https://github.com/dunay2/dvt/issues/1299)) ([2b60dd2](https://github.com/dunay2/dvt/commit/2b60dd265afa6a3bab736c70a319aaa00eea62da))
* **web:** Consolidate Canvas workbench screen chrome ([#1285](https://github.com/dunay2/dvt/issues/1285)) ([68e451f](https://github.com/dunay2/dvt/commit/68e451fd46d781894825b7ef3db60ee78e033d99))
* **web:** Enable first Canvas template creation ([#1287](https://github.com/dunay2/dvt/issues/1287)) ([fdb61c5](https://github.com/dunay2/dvt/commit/fdb61c500d9caab08ad3c9e045442d97c2eb4325))
* **web:** Fix Canvas workbench menu and template actions ([#1286](https://github.com/dunay2/dvt/issues/1286)) ([00dfadf](https://github.com/dunay2/dvt/commit/00dfadf750879616e5f9ce8e0d2c2eabfd47a9b2))
* **web:** Hide workbench shell rail ([6b6bc0a](https://github.com/dunay2/dvt/commit/6b6bc0a0c3e5f47d3fb228849a0aaff5cbba2ab5))
* **web:** Separate canvas draft persistence authority ([d9e3304](https://github.com/dunay2/dvt/commit/d9e3304fd0b3343e6a54762be82863ac7787ab6d))


### Performance Improvements

* **ci:** Run exact changed web tests ([#1298](https://github.com/dunay2/dvt/issues/1298)) ([ce12b36](https://github.com/dunay2/dvt/commit/ce12b363a58c841e71dbeb3b1105605f1dc75fbc))

## [5.26.0](https://github.com/dunay2/dvt/compare/v5.25.0...v5.26.0) (2026-05-18)


### Features

* **planner:** Add architecture authority query rails ([#1257](https://github.com/dunay2/dvt/issues/1257)) ([6072b37](https://github.com/dunay2/dvt/commit/6072b37032319e33b47bf00248f7ae7d31d11e3a))
* **planner:** Add architecture component graph command rails ([#1258](https://github.com/dunay2/dvt/issues/1258)) ([705dbd1](https://github.com/dunay2/dvt/commit/705dbd1902196fdec2bc13eb9db5db5a88e02744))
* **planner:** Add architecture design create command ([#1254](https://github.com/dunay2/dvt/issues/1254)) ([485fcce](https://github.com/dunay2/dvt/commit/485fcce60ab1f5df2a1224d28e9df3ee9bd1e762))
* **planner:** Add DB-first architecture authority schema ([5ccfa81](https://github.com/dunay2/dvt/commit/5ccfa81fdea5917f43f2c44afe4e9070ec686dff))
* **web:** Add dense operational run tables ([#1276](https://github.com/dunay2/dvt/issues/1276)) ([dc3b47d](https://github.com/dunay2/dvt/commit/dc3b47df61baf45fe574ea80f49809ce0e416212))
* **web:** Add Runs status refresh policy ([16be8bc](https://github.com/dunay2/dvt/commit/16be8bc4e1c4d1233936abb18807cf39c9bf1cb9))
* **web:** Converge Runs event timeline semantics ([9dfedea](https://github.com/dunay2/dvt/commit/9dfedea3057f6ec21de2a9c58457ee8aca79ac94))
* **web:** Route web Vitest changed suites ([c83b87d](https://github.com/dunay2/dvt/commit/c83b87db4e4851bf84ab57a9ee230da7dfa3a1dd))


### Bug Fixes

* **ci:** Harden AR-C2 evidence scope and fail-closed placeholders ([#1248](https://github.com/dunay2/dvt/issues/1248)) ([d187e31](https://github.com/dunay2/dvt/commit/d187e319cf02576387188e761faa48a29693cc19))
* **planner:** Show active claim recovery in next planning tasks ([#1246](https://github.com/dunay2/dvt/issues/1246)) ([4919acc](https://github.com/dunay2/dvt/commit/4919acc52264d60a3f73f7e4e17a3fc4d5ad258a))
* **web:** Integrate local alpha and canvas view work ([2ad8941](https://github.com/dunay2/dvt/commit/2ad8941739959b7fa7021952fce04e98c6455621))

## [5.25.0](https://github.com/dunay2/dvt/compare/v5.24.0...v5.25.0) (2026-05-15)


### Features

* **api:** Hard-cut AR-C2 Prometheus SLA metrics ([#1214](https://github.com/dunay2/dvt/issues/1214)) ([692dbe9](https://github.com/dunay2/dvt/commit/692dbe9f2d3416cb443a772946cbde11845c35eb))
* **contracts:** Unify plan verifier admission matrix ([fc8f341](https://github.com/dunay2/dvt/commit/fc8f34126974028cd2026b0c0f6e33e756be8942))
* **docs:** Add component engineering schema boundary ([18709a6](https://github.com/dunay2/dvt/commit/18709a6330164f5040b1f2ee8a75a6d49f446660))
* **engine:** Add plan schema-version admission policy ([#1212](https://github.com/dunay2/dvt/issues/1212)) ([d157740](https://github.com/dunay2/dvt/commit/d15774022bd6e6081473d7e0cae57881c034bbd5))
* **planner:** Add governance component command rail ([#1216](https://github.com/dunay2/dvt/issues/1216)) ([e759281](https://github.com/dunay2/dvt/commit/e7592813a36bbe45e8ecc8d2079fd49a2b145b24))


### Bug Fixes

* **api:** Lock state-store role bundle boundary ([#1211](https://github.com/dunay2/dvt/issues/1211)) ([5a332c1](https://github.com/dunay2/dvt/commit/5a332c17c7b2ab13c4eceacfcb8c1b8d7b2894fb))
* **ci:** Align engine coverage scope with engine workspace policy ([#1245](https://github.com/dunay2/dvt/issues/1245)) ([7793e84](https://github.com/dunay2/dvt/commit/7793e84af0f8724a272f695a12f0f15721bcb1a1))
* **contracts:** Close RC-G1 contract ownership drift ([#1225](https://github.com/dunay2/dvt/issues/1225)) ([f96b55f](https://github.com/dunay2/dvt/commit/f96b55fb16cf3806cd689d48361d7ccb97f715f0))
* **docs:** Keep stale claims out of next tasks ([cf9e962](https://github.com/dunay2/dvt/commit/cf9e9624e6c4c406967105653d1403a54eafec65))
* **planner:** Route active planning claims through next tasks ([dbe8fe6](https://github.com/dunay2/dvt/commit/dbe8fe6f962af25074837c4091e9c5e446cb059c))

## [5.24.0](https://github.com/dunay2/dvt/compare/v5.23.0...v5.24.0) (2026-05-13)


### Features

* **adapters:** Add zero-downtime schema rollback compatibility ([4461592](https://github.com/dunay2/dvt/commit/4461592eb90c8440f30e8df10f28f898205789cf))
* **adapters:** Partition run events by run id hash ([74f0003](https://github.com/dunay2/dvt/commit/74f0003841ac48900325fd8c08c5e93cf333f01a))
* **docs:** Add composite component hierarchy queries ([fbb65f3](https://github.com/dunay2/dvt/commit/fbb65f3c3b4af1ea0888fba280129e151a0ef2c1))
* **docs:** Add planning knowledge document rail ([0f9e673](https://github.com/dunay2/dvt/commit/0f9e673d72200504bac46de6ac995e0149cd2c78))
* **temporal:** Route Temporal step activities by capability ([2a9910b](https://github.com/dunay2/dvt/commit/2a9910bb14f47efe7a4724d102940b876ba90d50))


### Bug Fixes

* **adapters:** Require tenant mode in Postgres RLS ([#1173](https://github.com/dunay2/dvt/issues/1173)) ([3a8d470](https://github.com/dunay2/dvt/commit/3a8d4706ecc97d3a499bb7b02984a7b0db5561ba))
* **ci:** Enforce AR-C2 immutable evidence gate ([aaf0e22](https://github.com/dunay2/dvt/commit/aaf0e22e69670c62392b0fedee4332b0d2925b81))
* **ci:** Support DB-backed governance shard gate ([c4a109f](https://github.com/dunay2/dvt/commit/c4a109ff159124d572ffc5547dad16be0b32dc13))
* **docs:** Classify review invariant references ([#1193](https://github.com/dunay2/dvt/issues/1193)) ([b3dc8ef](https://github.com/dunay2/dvt/commit/b3dc8ef047c10f90566fa0253f1268a40d3bdee9))
* **web:** Hardcut local web authority to server projections ([#1162](https://github.com/dunay2/dvt/issues/1162)) ([bb84178](https://github.com/dunay2/dvt/commit/bb841786ab18972f3fc24cbc4b7c2330b2f8787d))

## [5.23.0](https://github.com/dunay2/dvt/compare/v5.22.0...v5.23.0) (2026-05-13)


### Features

* **docs:** Add component engineering record query ([b8aeaa2](https://github.com/dunay2/dvt/commit/b8aeaa28c457b6ce57b1d3aca407d1ccb6c84cc1))
* **docs:** Add governance unit tree query ([56c3827](https://github.com/dunay2/dvt/commit/56c3827a28ae7103deef30fc4c261e4e82a82830))
* **docs:** Add planning work intake focus query ([efa59c0](https://github.com/dunay2/dvt/commit/efa59c04e9532466cf0c5d06803550bcfd83b262))
* **engine:** Add adapter call circuit breaker ([0f301b8](https://github.com/dunay2/dvt/commit/0f301b8f598bb1aa2f50ae8ac464c2fa75b9bc97))
* **planner:** Add docs resolution overlays ([#1160](https://github.com/dunay2/dvt/issues/1160)) ([cf01d8b](https://github.com/dunay2/dvt/commit/cf01d8bce6eef915c463337b7cb17179bd9cd6f3))
* **planner:** Add relational component engineering records ([c8e4af4](https://github.com/dunay2/dvt/commit/c8e4af4842a56fe098e7ed6891261ee07ead38cc))
* **web:** Add Canvas project snapshot round trip ([39719d6](https://github.com/dunay2/dvt/commit/39719d6ebc5d05dab003c4ab03dcf154943148a1))
* **web:** Hardcut mock runtime from product composition ([7bca59b](https://github.com/dunay2/dvt/commit/7bca59baadaf3c03f9c076973a432abcfed62f26))


### Bug Fixes

* **ci:** Consolidate ADR-0000 workflow ownership ([#1175](https://github.com/dunay2/dvt/issues/1175)) ([a44714a](https://github.com/dunay2/dvt/commit/a44714ada60d59af862ffbd163a440770f4b0c57))
* **docs:** Expose governed feature work query ([ee31a18](https://github.com/dunay2/dvt/commit/ee31a180b8a4cf6542cf9f026805c0425516afba))
* **docs:** Filter task gap actions by reference ([6794527](https://github.com/dunay2/dvt/commit/67945279e323a484f10aea98fbfd287e900add2d))
* **docs:** Make planning DB the operational task source ([2cabebf](https://github.com/dunay2/dvt/commit/2cabebfbc9a4e083e135dc2afeaafdeb6690db23))
* **docs:** Normalize planning DB resolution filters ([9c5ab3a](https://github.com/dunay2/dvt/commit/9c5ab3aeb1b4c79587ce96f64e6628bb598c95a8))
* **docs:** Register feature mechanization references in planning DB ([#1187](https://github.com/dunay2/dvt/issues/1187)) ([6d50a32](https://github.com/dunay2/dvt/commit/6d50a32084c0d6ae0cd9a348ec432912e47cff07))
* **docs:** Shard governance fingerprint baseline ([88ca7eb](https://github.com/dunay2/dvt/commit/88ca7ebddc192e75007f22c48eafb80c1d12c2ad))
* **planner:** Filter resolved docs issues from focus queue ([4cff75f](https://github.com/dunay2/dvt/commit/4cff75f453092c430dd89ddf01fe0b6946a19683))

## [5.22.0](https://github.com/dunay2/dvt/compare/v5.21.0...v5.22.0) (2026-05-10)


### Features

* **adapters:** Add tenant-aware outbox shard assignment ([c5e7a76](https://github.com/dunay2/dvt/commit/c5e7a760d4434296b1b1da1b21b119ac9ab54724))
* **ci:** Add governed changed-slice closeout helper ([0b2380d](https://github.com/dunay2/dvt/commit/0b2380d0e7992661dffe5ed58e30349f86896515))
* **docs:** Add DB-backed PR readiness projection ([66c958a](https://github.com/dunay2/dvt/commit/66c958a84bf44bef2364fada36e49daa0bce9f0a))
* **docs:** Add DB-backed repository command catalog ([#1147](https://github.com/dunay2/dvt/issues/1147)) ([fd7d012](https://github.com/dunay2/dvt/commit/fd7d012d483b72cf3e17f69cab30af4ee5bca157))
* **docs:** Add docs disposition query queue ([#1152](https://github.com/dunay2/dvt/issues/1152)) ([755f59f](https://github.com/dunay2/dvt/commit/755f59f9a85603ac16e2d5c475d6ca3e139dc402))
* **docs:** Add planning query store operations ([195906f](https://github.com/dunay2/dvt/commit/195906f0259907f6c8f241d2abae2eabcc1ace8e))
* **docs:** Add task provenance ledger query ([ac3fd82](https://github.com/dunay2/dvt/commit/ac3fd8280179f06a6be04c25e91efcd5cc160bdc))
* **docs:** Make planning DB the canonical source ([919048b](https://github.com/dunay2/dvt/commit/919048b8ce9adc24f344741709be8a326cf524e0))
* **planner:** Add DB-first planning task queries ([e414749](https://github.com/dunay2/dvt/commit/e4147497aabb9a58d1839c702ddaa9f244e172d7))
* **planner:** Add planning governance query store ([c9d47ac](https://github.com/dunay2/dvt/commit/c9d47ac09845b4b7e06130bf21cb5f1385ed3adc))
* **planner:** Move governance import to DB-first snapshots ([3bc4540](https://github.com/dunay2/dvt/commit/3bc45401e6f76326c241d6ffddc1adbd623b5bb2))
* **planner:** Move governance reports to DB views ([cc8058a](https://github.com/dunay2/dvt/commit/cc8058a94ba3e595b59d8ba03487fe3f0213ef44))
* **planner:** Move workboard routing to DB task views ([255a9f6](https://github.com/dunay2/dvt/commit/255a9f640305a8f846519125beb78154df9f5ce7))
* **web:** Add server-owned workspace context rail ([#1146](https://github.com/dunay2/dvt/issues/1146)) ([70786c5](https://github.com/dunay2/dvt/commit/70786c5f93672f7c12b7ddde88bfd0159f0da45a))
* **web:** Render Canvas tabs as text-only labels ([647599f](https://github.com/dunay2/dvt/commit/647599fbf3a022279458dcf4a12de55cd62ef084))
* **web:** Render shell context as read-only badge ([3d11b4e](https://github.com/dunay2/dvt/commit/3d11b4e9b6b6269637cafde5aa5e38b6ce0ebd0f))


### Bug Fixes

* **ci:** Check staged whitespace in closeout helper ([968b68c](https://github.com/dunay2/dvt/commit/968b68c8d3e8d55b8e2744742b76ebd179b4d79e))
* **ci:** Route workflow scopes through semantic emitter ([c1acc3e](https://github.com/dunay2/dvt/commit/c1acc3e5362cc45ba94b2ecc2da80e939df2236f))
* **engine:** Expose outbox sharding facade ([f25d7ca](https://github.com/dunay2/dvt/commit/f25d7ca093e8d71b3d308f373b24d61b307db589))
* **web:** Correct runs domain semantic encapsulation ([eeaa42a](https://github.com/dunay2/dvt/commit/eeaa42ab1bd532d8b491b270a34ccf6f5551d0ac))
* **web:** Harden Canvas autosave and localized chrome ([0e784c4](https://github.com/dunay2/dvt/commit/0e784c472a26c392063f16a4cc36010a6f2dbe6f))
* **web:** Make shell workspace context read-only ([4a7c65c](https://github.com/dunay2/dvt/commit/4a7c65cc17a4d6d81e794d28455b2224dcc42ee4))

## [5.21.0](https://github.com/dunay2/dvt/compare/v5.20.0...v5.21.0) (2026-05-05)


### Features

* **api:** Add code workbench workspace file rails ([#1105](https://github.com/dunay2/dvt/issues/1105)) ([112b3c9](https://github.com/dunay2/dvt/commit/112b3c912ff6bc5144158ebbeebdf8a32ac8f50e))
* **web:** Add Canvas workbench tab placement ([#1101](https://github.com/dunay2/dvt/issues/1101)) ([aa457d7](https://github.com/dunay2/dvt/commit/aa457d74410505c61ad699470e8216cdb166e5f2))
* **web:** Improve Canvas node dragging and grid controls ([#1102](https://github.com/dunay2/dvt/issues/1102)) ([c156e1f](https://github.com/dunay2/dvt/commit/c156e1fffd9dc03a3d46ca79d27e04c143fb3652))


### Bug Fixes

* **api:** Align deploy entrypoints with workspace build ([#1112](https://github.com/dunay2/dvt/issues/1112)) ([582c11c](https://github.com/dunay2/dvt/commit/582c11cb6f6445963f581602af4c10c60086ec8e))
* **ci:** Restore ADR-0000 traceability gate ([d8bac2e](https://github.com/dunay2/dvt/commit/d8bac2ec801de9fbb43a66d72de446c127c9e7fd))
* **web:** Grant workspace files in local dev stack ([#1108](https://github.com/dunay2/dvt/issues/1108)) ([8c5eee9](https://github.com/dunay2/dvt/commit/8c5eee92d5f8f35a13989f67f0984e705ed9555f))
* **web:** Keep Canvas workbench tab labels readable ([8c14e75](https://github.com/dunay2/dvt/commit/8c14e75763c48afc743765d536852dea9fbffe70))
* **web:** Keep Canvas workbench tabs readable live ([#1106](https://github.com/dunay2/dvt/issues/1106)) ([986b192](https://github.com/dunay2/dvt/commit/986b19209f8d40196e57a5c55b6e2cd45754a7a5))
* **web:** Settle public login startup gate ([#1107](https://github.com/dunay2/dvt/issues/1107)) ([27d5749](https://github.com/dunay2/dvt/commit/27d5749d06af0924dbd6ede6d7c582c4663c7b4f))

## [5.20.0](https://github.com/dunay2/dvt/compare/v5.19.0...v5.20.0) (2026-05-04)


### Features

* **web:** Add protected session gate and login route ([#1093](https://github.com/dunay2/dvt/issues/1093)) ([3b445ac](https://github.com/dunay2/dvt/commit/3b445ac79e97397558e6193737f0f6d2fa1305b8))
* **web:** Complete TF-E2-A authoring draft hard cut and debt capture ([#1087](https://github.com/dunay2/dvt/issues/1087)) ([ee4c51a](https://github.com/dunay2/dvt/commit/ee4c51a54b0dad620b124cb1a18900d17cd1af02))

## [5.19.0](https://github.com/dunay2/dvt/compare/v5.18.0...v5.19.0) (2026-05-03)


### Features

* **docs:** Add component file governance map ([#1085](https://github.com/dunay2/dvt/issues/1085)) ([5d5012f](https://github.com/dunay2/dvt/commit/5d5012f6e8fa40a2f225d94c7848363997c36009))
* **docs:** Shard governance file index ([#1084](https://github.com/dunay2/dvt/issues/1084)) ([294150c](https://github.com/dunay2/dvt/commit/294150cc16febcfa7533a08bde204e998b2c6620))
* **temporal:** Add PlanRef continuation safety ([b60fefa](https://github.com/dunay2/dvt/commit/b60fefa3e5ad5415c7396887d0bca68ffcf9d3e2))
* **web:** Add first canvas authoring live proof ([#1067](https://github.com/dunay2/dvt/issues/1067)) ([2bb02b1](https://github.com/dunay2/dvt/commit/2bb02b1b64da502ac87630dff4dc6bb8a998d69f))
* **web:** Add ready canvas node authoring ([1f224e6](https://github.com/dunay2/dvt/commit/1f224e654af0aa1353c6db9dd37fe97df9539180))
* **web:** Harden canvas authoring and command query governance ([#1061](https://github.com/dunay2/dvt/issues/1061)) ([5e2eabf](https://github.com/dunay2/dvt/commit/5e2eabf3b537e832baff9f134b327eb8b014354b))


### Bug Fixes

* **ci:** Accept normalized governance generated artifacts ([f320dcd](https://github.com/dunay2/dvt/commit/f320dcd873bfc748f3023314d0be263bd9c42bf6))
* **temporal:** Remove Temporal scoped plan dispatch legacy ([#1070](https://github.com/dunay2/dvt/issues/1070)) ([10e80b8](https://github.com/dunay2/dvt/commit/10e80b8b3f40f6fa11f415c9916d5ffda9d94daa))
* **web:** Clean Canvas static analysis warnings ([97b6a91](https://github.com/dunay2/dvt/commit/97b6a91493acf09386c89e55c0bb990bd0ccd99d))
* **web:** Close first-authoring live proof persistence ([028c15c](https://github.com/dunay2/dvt/commit/028c15c7961846429f0d4da9939ba48f524995ea))
* **web:** Harden canvas auth and layout operability ([813494f](https://github.com/dunay2/dvt/commit/813494fc5f3828411175a555c2c566d81933dc24))
* **web:** Harden startup route readiness ([6e21eff](https://github.com/dunay2/dvt/commit/6e21eff5222eca5e76cff8c345444fb838a7638e))
* **web:** Preserve frontend operator position ([6c0726a](https://github.com/dunay2/dvt/commit/6c0726a1215b25dea4df9aa7901d1d97eba1a06a))
* **web:** Stabilize native Cypress execution ([#1080](https://github.com/dunay2/dvt/issues/1080)) ([15f65de](https://github.com/dunay2/dvt/commit/15f65deb8c1f203a3f076e3dcebfc5fd6cab57b6))

## [5.18.0](https://github.com/dunay2/dvt/compare/v5.17.0...v5.18.0) (2026-04-29)


### Features

* **web:** Harden Canvas authoring lifecycle ([#1028](https://github.com/dunay2/dvt/issues/1028)) ([1122a86](https://github.com/dunay2/dvt/commit/1122a86446715cb7c0b2ff2351f7c8ed157bc0ed))


### Bug Fixes

* **adapters:** Close API tenant QA hardening gaps ([#1033](https://github.com/dunay2/dvt/issues/1033)) ([c0047ca](https://github.com/dunay2/dvt/commit/c0047ca470696ce8d7f38d809fd7214a4bbb7c80))
* **adapters:** Harden Postgres service access isolation ([#1031](https://github.com/dunay2/dvt/issues/1031)) ([c7a293c](https://github.com/dunay2/dvt/commit/c7a293c41f6cd97e032613ba1889979c1317c11d))
* **api:** Bootstrap local Temporal posture for dev app ([#1023](https://github.com/dunay2/dvt/issues/1023)) ([fe3129f](https://github.com/dunay2/dvt/commit/fe3129f832f720fd061525a036f194a2fefe230a))
* **contracts:** Hard-cut provider startRun to PlanRef ([#1025](https://github.com/dunay2/dvt/issues/1025)) ([b55e7a7](https://github.com/dunay2/dvt/commit/b55e7a7e40e9e778263ba24b5a12cab674fb3fb2))
* **contracts:** Hard-cut runtime provider vocabulary to Temporal ([#1026](https://github.com/dunay2/dvt/issues/1026)) ([49d5a98](https://github.com/dunay2/dvt/commit/49d5a98b8ca388453b9e116a893398ce384a4e17))
* **temporal:** Harden PlanRef config and startup readiness ([#1041](https://github.com/dunay2/dvt/issues/1041)) ([3eaef36](https://github.com/dunay2/dvt/commit/3eaef3638acded2e0f5d1d76f8ea6c5aa9604f3a))
* **web:** Allow shell startup through backend degradation ([#1042](https://github.com/dunay2/dvt/issues/1042)) ([f92341c](https://github.com/dunay2/dvt/commit/f92341c364b84b7737e06a50d8264345d84b8bdf))
* **web:** Close live selected-closure browser proof lane ([#1027](https://github.com/dunay2/dvt/issues/1027)) ([8eebdb0](https://github.com/dunay2/dvt/commit/8eebdb0858cdcb14399342db3b591d9b3f272782))
* **web:** Complete Canvas Fowler runtime policy hardening ([#1032](https://github.com/dunay2/dvt/issues/1032)) ([f7755b8](https://github.com/dunay2/dvt/commit/f7755b8472604b870f52e908d4317d3feae1e006))
* **web:** Preserve draft snapshot metadata ([e1c6ba2](https://github.com/dunay2/dvt/commit/e1c6ba2ef26760538680c8799323526ccb738c9b))
* **web:** Remove Canvas authoring topology drift ([#1030](https://github.com/dunay2/dvt/issues/1030)) ([98e9e62](https://github.com/dunay2/dvt/commit/98e9e62a379f860f8159ac2e652e7aaf7fb959ae))
* **web:** Resolve Canvas graph strategy drift ([#1029](https://github.com/dunay2/dvt/issues/1029)) ([e4c6702](https://github.com/dunay2/dvt/commit/e4c6702e03719142689b041c1b1f2bceaa1bfb6a))

## [5.17.0](https://github.com/dunay2/dvt/compare/v5.16.0...v5.17.0) (2026-04-24)


### Features

* **api:** Add start-run boundary and runtime composition seams ([#1006](https://github.com/dunay2/dvt/issues/1006)) ([7ebbfad](https://github.com/dunay2/dvt/commit/7ebbfadea4792058f9b5b3225c59cec24019c4ed))
* **api:** Adopt selected-closure execution planning ([#1016](https://github.com/dunay2/dvt/issues/1016)) ([210f91c](https://github.com/dunay2/dvt/commit/210f91cb5986b5dd46e9479d5cab43a10bf1030b))
* **contracts:** Add execution selection contract pack ([#1014](https://github.com/dunay2/dvt/issues/1014)) ([4c033b3](https://github.com/dunay2/dvt/commit/4c033b3437b43cfb0a55fa4be690b2ba107a3359))
* **contracts:** Add workspace authoring draft aggregate ([#1011](https://github.com/dunay2/dvt/issues/1011)) ([becc1d3](https://github.com/dunay2/dvt/commit/becc1d36566c444ada70834630bb8a2ba4d90220))


### Bug Fixes

* **api:** Componentize plan-route response translation and restore API build ([#1002](https://github.com/dunay2/dvt/issues/1002)) ([3c645d1](https://github.com/dunay2/dvt/commit/3c645d13de9158e032a7723ba33af09b571e00d8))
* **api:** Harden runtime authorization and engine seams ([#1015](https://github.com/dunay2/dvt/issues/1015)) ([d1d0193](https://github.com/dunay2/dvt/commit/d1d01932dc900615b4e965a53535f41bc2b3570c))
* **api:** Prevent client-authored start-run identity ([#1012](https://github.com/dunay2/dvt/issues/1012)) ([627f915](https://github.com/dunay2/dvt/commit/627f9155cd2611ab2d05bca5ffdad9532c962c79))
* **ci:** Restore ADR traceability gate ([#1009](https://github.com/dunay2/dvt/issues/1009)) ([fed85e9](https://github.com/dunay2/dvt/commit/fed85e9c702cf5e3a3fb57105e1f7a9913b08e08))
* **temporal:** Harden activity dependency wiring ([8e81514](https://github.com/dunay2/dvt/commit/8e8151406d5a363f01d94fbbc0b8ccbbb48971d2))
* **web:** Extend local dev auth token TTL ([#1007](https://github.com/dunay2/dvt/issues/1007)) ([7058596](https://github.com/dunay2/dvt/commit/7058596520e0f724e3291756f3c229411e6818ca))
* **web:** Resolve Sonar findings and track UX proof gaps ([#1018](https://github.com/dunay2/dvt/issues/1018)) ([6e7b983](https://github.com/dunay2/dvt/commit/6e7b983a30e7a960eb955b30825a17f4c2aa3ca7))

## [5.16.0](https://github.com/dunay2/dvt/compare/v5.15.0...v5.16.0) (2026-04-18)


### Features

* **adapters:** Add artifacts-owned S08 plan-store read-write ports ([#745](https://github.com/dunay2/dvt/issues/745)) ([6ae354a](https://github.com/dunay2/dvt/commit/6ae354ad5a91c7e1c2129564bec05c08d4b6c877))
* **adapters:** Add lineage DLQ alerting and automatic replay controls ([#672](https://github.com/dunay2/dvt/issues/672)) ([451a60f](https://github.com/dunay2/dvt/commit/451a60f6692c07095798b45ceab6af1556644bac))
* **adapters:** Add lineage runtime and worker ([#476](https://github.com/dunay2/dvt/issues/476)) ([2c895bd](https://github.com/dunay2/dvt/commit/2c895bd171c6e73465fdc73787441cc6da84161d))
* **adapters:** Alinea guards de transición y shape-checking en run-domain y adapter-postgres ([#779](https://github.com/dunay2/dvt/issues/779)) ([7c7986e](https://github.com/dunay2/dvt/commit/7c7986ee6e1537f3a0fcf5561e5db0729b163c35))
* **adapters:** Evolve Postgres plan store to three-part compatibility model ([#747](https://github.com/dunay2/dvt/issues/747)) ([efebb75](https://github.com/dunay2/dvt/commit/efebb75406b9efe6cc2baa324f3be1cd51f94f41))
* **adapters:** Pin archived terminal snapshots ([#525](https://github.com/dunay2/dvt/issues/525)) ([ef9efcf](https://github.com/dunay2/dvt/commit/ef9efcf30dd02bb3022ab9111dc5e174f1aaef6c))
* **adapters:** remove simulateError and harden intent identity ([#592](https://github.com/dunay2/dvt/issues/592)) ([ea6973d](https://github.com/dunay2/dvt/commit/ea6973d0a82c87a6e8318d1f8d18fccb604469b4))
* **adapters:** S06 + S01 — Migration version table and dead contract cleanup ([#538](https://github.com/dunay2/dvt/issues/538)) ([7c63073](https://github.com/dunay2/dvt/commit/7c63073e64163a9a1962d218c9c034664c5d9831))
* Add G7 projector worker runtime ([#487](https://github.com/dunay2/dvt/issues/487)) ([8c6f31e](https://github.com/dunay2/dvt/commit/8c6f31e276dc08f242faa3193a158f9cd4863df0))
* **api:** Add backpressure resilience envelope ([#532](https://github.com/dunay2/dvt/issues/532)) ([f0b1577](https://github.com/dunay2/dvt/commit/f0b157705450f9cb7593edc86314da6774ed46be))
* **api:** Add explicit cancel route and shared command execution ([#640](https://github.com/dunay2/dvt/issues/640)) ([f782bd4](https://github.com/dunay2/dvt/commit/f782bd4af27591fe35aa3d222c87223f31d7c731))
* **api:** Add external compile route boundary and SRP split ([#973](https://github.com/dunay2/dvt/issues/973)) ([2e79a31](https://github.com/dunay2/dvt/commit/2e79a3160a63527802284484ed042a7b8cde7db6))
* **api:** Add planner-backed stored plan start flow ([#533](https://github.com/dunay2/dvt/issues/533)) ([f960284](https://github.com/dunay2/dvt/commit/f9602845365aa0e33012bfecdfcf15b7fb12b825))
* **api:** Add protected workspace graph-draft boundary ([#969](https://github.com/dunay2/dvt/issues/969)) ([f082d77](https://github.com/dunay2/dvt/commit/f082d77b6d2680b0399a782c9600e008873e7772))
* **api:** Add raw SQL admission snapshot source ([#524](https://github.com/dunay2/dvt/issues/524)) ([6190a41](https://github.com/dunay2/dvt/commit/6190a415dacf462e7742832d8945fdedd7fe6a30))
* **api:** Add reconciler health visibility ([#564](https://github.com/dunay2/dvt/issues/564)) ([4a96f94](https://github.com/dunay2/dvt/commit/4a96f94c8e1b4bc50b180e76ce05586cd81afb56))
* **api:** Add runtime query routes and execution guards ([#517](https://github.com/dunay2/dvt/issues/517)) ([699ca7c](https://github.com/dunay2/dvt/commit/699ca7cbdfbb23d89b71373d134a9fa51bcbdb55))
* **api:** Add startRun admission foundation ([#522](https://github.com/dunay2/dvt/issues/522)) ([1c52118](https://github.com/dunay2/dvt/commit/1c52118ae16e42211650023367e6e4c0f00853cd))
* **api:** Add startRun target-adapter registry wiring ([#727](https://github.com/dunay2/dvt/issues/727)) ([c39574b](https://github.com/dunay2/dvt/commit/c39574b7df1ed9b46c0eff9cf92feb0e32da6a0b))
* **api:** Admission control operability — decision telemetry and capacity gauges ([#628](https://github.com/dunay2/dvt/issues/628)) ([af10c43](https://github.com/dunay2/dvt/commit/af10c43f50b818cd4913cf2f9397167d69128a86))
* **api:** Align preview profile contract and graph validation ([#863](https://github.com/dunay2/dvt/issues/863)) ([abd1411](https://github.com/dunay2/dvt/commit/abd1411613be6cc963c3ff148597dd9d10c6b114))
* **api:** Emit lane C SLA telemetry and align canonical manuals ([#772](https://github.com/dunay2/dvt/issues/772)) ([d952763](https://github.com/dunay2/dvt/commit/d9527637cc4a872bd31a214278395a7e3337c4c3))
* **api:** Expose run provenance linkage on status reads ([#918](https://github.com/dunay2/dvt/issues/918)) ([990d954](https://github.com/dunay2/dvt/commit/990d954b7aa968d2ac4a59f33076760107c6fab7))
* **api:** Expose run read evidence with attempt-safe diagnostics ([#883](https://github.com/dunay2/dvt/issues/883)) ([1ecdba4](https://github.com/dunay2/dvt/commit/1ecdba4603a120175157926662a3316ddf7e3aa5))
* **api:** Expose snapshot staleness in run status route ([#671](https://github.com/dunay2/dvt/issues/671)) ([8b16ee4](https://github.com/dunay2/dvt/commit/8b16ee481771ca8b5726c21bb4e18acacf4932cc))
* **api:** Harden start-run parser edges ([#570](https://github.com/dunay2/dvt/issues/570)) ([7b917fb](https://github.com/dunay2/dvt/commit/7b917fba4141e029fe516c37d810ed35028f7bd8))
* **ci:** Add AR-C2 evidence collector MVP command ([#789](https://github.com/dunay2/dvt/issues/789)) ([f6ae619](https://github.com/dunay2/dvt/commit/f6ae619f90afc7bc91564609ce4c86d6630cb47c))
* **ci:** Add shared preflight and PR log triage ([#729](https://github.com/dunay2/dvt/issues/729)) ([bdc4cd4](https://github.com/dunay2/dvt/commit/bdc4cd4a49d9e0452179e2e613ff2d348f3d7069))
* **contracts:** Adopt structured contract errors and SRP plan ([#749](https://github.com/dunay2/dvt/issues/749)) ([51b0918](https://github.com/dunay2/dvt/commit/51b091896cbb0b4f1e95b729b37fe0d7e32d4fab))
* **contracts:** Complete planner Stage 1.1 boundary canonization ([#511](https://github.com/dunay2/dvt/issues/511)) ([e3c8e24](https://github.com/dunay2/dvt/commit/e3c8e243ff9f0c3b1268e7de38c8f41bec89a5aa))
* **contracts:** Formalize shared start-run boundary ([#916](https://github.com/dunay2/dvt/issues/916)) ([83070c1](https://github.com/dunay2/dvt/commit/83070c16f61d5ccdd00a79360ae7f904987c14c0))
* **contracts:** Freeze SQL-first preview boundary ([#934](https://github.com/dunay2/dvt/issues/934)) ([1508fe8](https://github.com/dunay2/dvt/commit/1508fe868e38c5b7156a46f49961e8aaacf0983c))
* **contracts:** Freeze workspace graph-draft persistence boundary ([#968](https://github.com/dunay2/dvt/issues/968)) ([9eaad20](https://github.com/dunay2/dvt/commit/9eaad2067d645e239175c4651ac9333be796dc50))
* **contracts:** Govern execution plan versioning ([#518](https://github.com/dunay2/dvt/issues/518)) ([90f445c](https://github.com/dunay2/dvt/commit/90f445c45f52c712e2e9fe8715ff4df4a8424889))
* **contracts:** Govern step retry policy in execution plans ([#917](https://github.com/dunay2/dvt/issues/917)) ([db5e213](https://github.com/dunay2/dvt/commit/db5e213af05dacafb3dad73fa514ec5390b5e3a3))
* **docs,adapters:** Consolidate remaining value slices ([#590](https://github.com/dunay2/dvt/issues/590)) ([ea7bbc0](https://github.com/dunay2/dvt/commit/ea7bbc0bf5b9a614c63f85b1ecc26ae7687f1263))
* **engine:** Add dedicated recover-run command boundary ([#841](https://github.com/dunay2/dvt/issues/841)) ([6ca5def](https://github.com/dunay2/dvt/commit/6ca5def47c602bb2f1dcafddbf5b96927bfec48a))
* **engine:** Centralize plan integrity verification at engine entry ([#819](https://github.com/dunay2/dvt/issues/819)) ([1aab09d](https://github.com/dunay2/dvt/commit/1aab09d6ecaf50cc1a48d60a78192bdee36f995e))
* **engine:** Formalize snapshot recovery and startup hardening ([#459](https://github.com/dunay2/dvt/issues/459)) ([4a88b41](https://github.com/dunay2/dvt/commit/4a88b4155e0f789e0084c872330cba55f551b381))
* **engine:** Gobernanza y boundary público para runExecutionContextRef y StepKind ([#781](https://github.com/dunay2/dvt/issues/781)) ([2ecd044](https://github.com/dunay2/dvt/commit/2ecd044b369aa1357f58a48413022254fb5d614d))
* **engine:** Harden run execution context boundary and publish engine derivation docs ([#763](https://github.com/dunay2/dvt/issues/763)) ([f36f134](https://github.com/dunay2/dvt/commit/f36f13480d077f67a83bd2b83a758c9155dbfe74))
* **engine:** Separate retry-run recovery from step-level signals ([#840](https://github.com/dunay2/dvt/issues/840)) ([87bc79a](https://github.com/dunay2/dvt/commit/87bc79af83f339314b2aea82947e1a2eb72c8333))
* **planner:** Add manifestRef cache in PlannerFacade ([#681](https://github.com/dunay2/dvt/issues/681)) ([8c32c89](https://github.com/dunay2/dvt/commit/8c32c89d661dab1b929900367466f34e8136e414))
* **planner:** Add stepTypeConfig validation for plan verifier ([#795](https://github.com/dunay2/dvt/issues/795)) ([3d0cd66](https://github.com/dunay2/dvt/commit/3d0cd66f62c455607476bd4d710692336c3d722b))
* **planner:** Complete MW-A2 policy-first QA closure ([#800](https://github.com/dunay2/dvt/issues/800)) ([c081750](https://github.com/dunay2/dvt/commit/c0817503a1e41ab90945c3aa5c1562f3a6cba06e))
* **planner:** Generalize runtime boundaries and planner hardening ([#813](https://github.com/dunay2/dvt/issues/813)) ([a9b5043](https://github.com/dunay2/dvt/commit/a9b50435fc6271405a17ecec352fcb0fa0e33a87))
* **planner:** Generalize runtime boundaries and planner hardening ([#814](https://github.com/dunay2/dvt/issues/814)) ([f555d2a](https://github.com/dunay2/dvt/commit/f555d2ae4591cbf1cceb6bfcc4c0776571b436fc))
* **state-store:** Add archive artifact helpers ([#523](https://github.com/dunay2/dvt/issues/523)) ([065ac4d](https://github.com/dunay2/dvt/commit/065ac4d090d71ba2e07b652a3a61b1d9b1254fff))
* **state-store:** Archive export, verifier, Postgres adapter, and test coverage ([#535](https://github.com/dunay2/dvt/issues/535)) ([bac3b4c](https://github.com/dunay2/dvt/commit/bac3b4c9bbc79c035284045b75f5ab782c8510cb))
* **state-store:** G5-PR2 — Deferred deletion and restore ([#536](https://github.com/dunay2/dvt/issues/536)) ([91fa3a0](https://github.com/dunay2/dvt/commit/91fa3a0eb21e41fe2f7d5691fde62e2490928f2c))
* **state-store:** G5-PR3 — Delivery buffer retention and purge ([#540](https://github.com/dunay2/dvt/issues/540)) ([709782b](https://github.com/dunay2/dvt/commit/709782bae3e8a4abba0e9666bad18ed82e6ea4ce))
* **state-store:** S12 — Remove deprecated write paths ([#597](https://github.com/dunay2/dvt/issues/597)) ([19181b6](https://github.com/dunay2/dvt/commit/19181b60027e51e9374a9e4f60461954592735a5))
* **temporal:** Add production DBT worker host and binding hardening ([#951](https://github.com/dunay2/dvt/issues/951)) ([34669c6](https://github.com/dunay2/dvt/commit/34669c62270c7c520453543e1df9548c02f4bf71))
* **temporal:** Preserve completed step results across continue-as-new ([#596](https://github.com/dunay2/dvt/issues/596)) ([dcd9a70](https://github.com/dunay2/dvt/commit/dcd9a70fe205c2b99996f2a95923d1c89b77b041))
* **web:** Add backend health banner and retry flow ([#739](https://github.com/dunay2/dvt/issues/739)) ([e3488c8](https://github.com/dunay2/dvt/commit/e3488c834ba8d14c9b698328ccd84718a7180501))
* **web:** Add canvas palette control and restore grid visibility ([#950](https://github.com/dunay2/dvt/issues/950)) ([c36d61d](https://github.com/dunay2/dvt/commit/c36d61d98f735b137cd01ecebb1ca9eddf90cacc))
* **web:** Add explicit transformation canvas strategy mode ([#862](https://github.com/dunay2/dvt/issues/862)) ([3d91f28](https://github.com/dunay2/dvt/commit/3d91f28fedbe6f972d0ba2c646ae46b055f04876))
* **web:** Add live run console terminal ([#811](https://github.com/dunay2/dvt/issues/811)) ([c51dbe2](https://github.com/dunay2/dvt/commit/c51dbe2fc5bc78790710dbac36462ee2597fbbb5))
* **web:** Add shell health banner with retry countdown ([#740](https://github.com/dunay2/dvt/issues/740)) ([63688dd](https://github.com/dunay2/dvt/commit/63688ddde28823bd1f66ff68ca428dac8f802ebb))
* **web:** Add workspace code explorer view ([#812](https://github.com/dunay2/dvt/issues/812)) ([37ddc68](https://github.com/dunay2/dvt/commit/37ddc68a953f4414079a913576c9dfba30982852))
* **web:** Advance TF-E1 end-to-end run flow ([#845](https://github.com/dunay2/dvt/issues/845)) ([bb71527](https://github.com/dunay2/dvt/commit/bb715276f345c5975c837b04a1a8bf8eb72f7ea6))
* **web:** Close selection-scoped transformation authoring ([#958](https://github.com/dunay2/dvt/issues/958)) ([7e33d0c](https://github.com/dunay2/dvt/commit/7e33d0ce132b5dcd203cca58e1e61af8a28fbf9a))
* **web:** Compact shell chrome and canvas status ([#942](https://github.com/dunay2/dvt/issues/942)) ([717ce1e](https://github.com/dunay2/dvt/commit/717ce1e2f82661d6e12e326983e3cc8d666df965))
* **web:** Embed Monaco review surfaces and align runtime capabilities ([#809](https://github.com/dunay2/dvt/issues/809)) ([d976226](https://github.com/dunay2/dvt/commit/d9762261cd7e8e98a51747c19933a5ea1804a4b1))
* **web:** Enforce TF-E1-A node composition constraints ([#848](https://github.com/dunay2/dvt/issues/848)) ([d41badd](https://github.com/dunay2/dvt/commit/d41badd604ed1e7d3efa742514bbbb42f8a61a7d))
* **web:** Expose run execution provenance in run workspace ([#859](https://github.com/dunay2/dvt/issues/859)) ([2ac521e](https://github.com/dunay2/dvt/commit/2ac521ef5d9ef0653c62ee59deaf0548848f8c19))
* **web:** Expose transformation authoring mode in canvas toolbar ([#866](https://github.com/dunay2/dvt/issues/866)) ([6055190](https://github.com/dunay2/dvt/commit/60551903ee32f05b3fdb6e47dea5ba54470e1ef5))
* **web:** Finalize TF-E1-C result UX ([#928](https://github.com/dunay2/dvt/issues/928)) ([d2b5551](https://github.com/dunay2/dvt/commit/d2b5551c2c119ef32c930e0c97b0f98d836fa540))
* **web:** Harden canvas authoring shell flows ([#954](https://github.com/dunay2/dvt/issues/954)) ([50a8505](https://github.com/dunay2/dvt/commit/50a85054a5890125e7824509cdf8ebb19f36fb6d))
* **web:** Harden F-04 data-source service boundary and track residual risks ([#768](https://github.com/dunay2/dvt/issues/768)) ([bc7ff66](https://github.com/dunay2/dvt/commit/bc7ff665826607d228d73cb44e5d52d5cf456a4b))
* **web:** Harden transformation flow and align F-23 docs ([#817](https://github.com/dunay2/dvt/issues/817)) ([dcd46af](https://github.com/dunay2/dvt/commit/dcd46af99d7983d15f3e0a9f77bc729b4ad55638))
* **web:** Harden transformation flow and align F-23 docs ([#839](https://github.com/dunay2/dvt/issues/839)) ([72a2035](https://github.com/dunay2/dvt/commit/72a203594b5a3bee943fe544c0449d11aca6aa05))
* **web:** Normalize query key ownership for shell health and runs ([#853](https://github.com/dunay2/dvt/issues/853)) ([7d88c7c](https://github.com/dunay2/dvt/commit/7d88c7c4d1701765a35bce97c3cac9700e9ecf91))
* **web:** Persist transformation preview provenance before start-run ([#920](https://github.com/dunay2/dvt/issues/920)) ([f01f22e](https://github.com/dunay2/dvt/commit/f01f22ea96c2acd96fed01fc16983b2d22a20fff))
* **web:** Refactor canvas controller: modularización, hardening y pruebas negativas ([#780](https://github.com/dunay2/dvt/issues/780)) ([58acb0d](https://github.com/dunay2/dvt/commit/58acb0d20b04b0920f40cd36535a01e20c0e8c9c))
* **web:** Set raven loading screen and favicon ([#657](https://github.com/dunay2/dvt/issues/657)) ([81bf074](https://github.com/dunay2/dvt/commit/81bf074d47392bd9db15d17169f67de7202fb332))
* **web:** Standardize query boundaries for operator views ([#869](https://github.com/dunay2/dvt/issues/869)) ([6cbfed1](https://github.com/dunay2/dvt/commit/6cbfed1f09ca765ac38c97a5303dc1d92434c7f5))
* **web:** Surface snapshot hash in run workspace ([#844](https://github.com/dunay2/dvt/issues/844)) ([71d79ea](https://github.com/dunay2/dvt/commit/71d79ea9a88d8af04c9231bdfa9e3a10c9a867a5))


### Bug Fixes

* **adapter-postgres:** quote stale snapshot schema ([#468](https://github.com/dunay2/dvt/issues/468)) ([5d7c1d0](https://github.com/dunay2/dvt/commit/5d7c1d044d5f96c3c503e8414d08e46a1d4c0524))
* **adapters:** Align pending cancel flow and plan-store canonical persistence ([#802](https://github.com/dunay2/dvt/issues/802)) ([9cea707](https://github.com/dunay2/dvt/commit/9cea707841372fd989987e8f8b937cdb98f3cf81))
* **adapters:** Close S19-F1-C snapshot queue closure evidence ([#790](https://github.com/dunay2/dvt/issues/790)) ([358c2c6](https://github.com/dunay2/dvt/commit/358c2c65502c219e9f24f36aadd1d3fa5fcc958f))
* **adapters:** Close Sonar blockers and align adapter docs ([#645](https://github.com/dunay2/dvt/issues/645)) ([466771e](https://github.com/dunay2/dvt/commit/466771e5fed8de1186e5bc4bd2661ef5fe075010))
* **adapters:** Handle snapshot claim ownership races across queue and worker ([#698](https://github.com/dunay2/dvt/issues/698)) ([bd804e8](https://github.com/dunay2/dvt/commit/bd804e82380d881d45878377176c593ad87d90bd))
* **adapters:** Harden archive SQL and validation ([#587](https://github.com/dunay2/dvt/issues/587)) ([b59c29c](https://github.com/dunay2/dvt/commit/b59c29cca737088977fa2b02f790988b31b67ffe))
* **adapters:** Harden lineage stale-claim recovery and redaction coverage ([#647](https://github.com/dunay2/dvt/issues/647)) ([0323b54](https://github.com/dunay2/dvt/commit/0323b54af9ddc97900c236b71dffb3db486095a6))
* **adapters:** Harden outbox worker startup abort handling and add manuals ([#794](https://github.com/dunay2/dvt/issues/794)) ([e4d1848](https://github.com/dunay2/dvt/commit/e4d184888cd6d9d72d6ba72375781acd00f792ce))
* **adapters:** Harden outbox-worker cleanup error serialization ([#483](https://github.com/dunay2/dvt/issues/483)) ([d97f755](https://github.com/dunay2/dvt/commit/d97f755f08568fca0b469f9dcef0202b998d7a2a))
* **adapters:** Harden retention archive destination and object-store checks ([#666](https://github.com/dunay2/dvt/issues/666)) ([a331c7d](https://github.com/dunay2/dvt/commit/a331c7d7ff308765065abc56f8b3b1a7ff44056e))
* **adapters:** Harden snapshot retry errors and fallback polling cadence ([#736](https://github.com/dunay2/dvt/issues/736)) ([cd84eef](https://github.com/dunay2/dvt/commit/cd84eefcddf4215ab452f6d7916fc92b4a4ec39c))
* **adapters:** Make outbox claim timeout configurable ([#568](https://github.com/dunay2/dvt/issues/568)) ([f1b3b31](https://github.com/dunay2/dvt/commit/f1b3b3163401f138a19b81d8a34a3be69822dba3))
* **adapters:** Normalize Temporal not-found detection robustness ([#572](https://github.com/dunay2/dvt/issues/572)) ([f848b4a](https://github.com/dunay2/dvt/commit/f848b4a0fa6c7f1c95f8b6897f77e2c17edc9a8a))
* **adapters:** Remove stringly run metadata errors ([#712](https://github.com/dunay2/dvt/issues/712)) ([91341f1](https://github.com/dunay2/dvt/commit/91341f130d01238a48769cd052ed9608b4a2098b))
* **adapters:** Replace stale snapshot lateral scan with run event heads ([#656](https://github.com/dunay2/dvt/issues/656)) ([5942f32](https://github.com/dunay2/dvt/commit/5942f3260e7e5413a0146f2354e69f5613b6cd61))
* **adapters:** Require explicit prod opt-in for filesystem retention ([#692](https://github.com/dunay2/dvt/issues/692)) ([f42b25d](https://github.com/dunay2/dvt/commit/f42b25df633e1e3b466c82a5b726f9daceb385ff))
* **adapters:** Resolve merge conflicts for snapshot staleness ([#682](https://github.com/dunay2/dvt/issues/682)) ([8c96fbf](https://github.com/dunay2/dvt/commit/8c96fbf8d112dfce870e96894a2d88500a28bfb5))
* **adapters:** Snapshot step-activity registry for deterministic dispatch ([#846](https://github.com/dunay2/dvt/issues/846)) ([6922b49](https://github.com/dunay2/dvt/commit/6922b49fb36a1d171744a27748263eb9c33e5b0e))
* **adapters:** Tighten claim timeout and docs guards ([#576](https://github.com/dunay2/dvt/issues/576)) ([30d3907](https://github.com/dunay2/dvt/commit/30d39078030718b7bab7c8cfd61fb2e52af1c558))
* **api:** Add local dev stack startup helper and fix lineage worker build ([#939](https://github.com/dunay2/dvt/issues/939)) ([5d5ddc5](https://github.com/dunay2/dvt/commit/5d5ddc5df0b7eb23d840a277f0a1068daf8d37b1))
* **api:** Align staleness telemetry wiring and null handling ([#690](https://github.com/dunay2/dvt/issues/690)) ([17f765c](https://github.com/dunay2/dvt/commit/17f765c490befbc00585d56ad5517aba42489bab))
* **api:** Align startRun facade result contract and HTTP mapping ([#650](https://github.com/dunay2/dvt/issues/650)) ([5ce6f28](https://github.com/dunay2/dvt/commit/5ce6f2814d3e9ccfc0a71535879008daa0027567))
* **api:** Build workspace dependencies before dev startup ([#854](https://github.com/dunay2/dvt/issues/854)) ([fc4a62c](https://github.com/dunay2/dvt/commit/fc4a62c6c6ba3273ebee9684b591a5f0a188f71b))
* **api:** Decouple run-command parser error plumbing and add negative tests ([#699](https://github.com/dunay2/dvt/issues/699)) ([132202c](https://github.com/dunay2/dvt/commit/132202cf49b8766a555b96206d2dc3efd1033063))
* **api:** Delay staleness telemetry until status lookup succeeds ([#702](https://github.com/dunay2/dvt/issues/702)) ([9ade772](https://github.com/dunay2/dvt/commit/9ade77247ce0ad17ab6260cd4108c3928ab46568))
* **api:** Enforce admin RBAC on rebuild snapshot route ([#762](https://github.com/dunay2/dvt/issues/762)) ([bf7bc08](https://github.com/dunay2/dvt/commit/bf7bc08de1c89a037af387484731d97665986c53))
* **api:** Enforce explicit admin RBAC for maintenance routes ([#792](https://github.com/dunay2/dvt/issues/792)) ([92ce493](https://github.com/dunay2/dvt/commit/92ce49389bb0f35c38dad1620b96f16d17f5d12a))
* **api:** Expose snapshot staleness safely and harden boolean env parsing ([#680](https://github.com/dunay2/dvt/issues/680)) ([436eae0](https://github.com/dunay2/dvt/commit/436eae0ad3ccb63b264f562f4d2a21a683e20eff))
* **api:** Generalize run-command parser errors and reinforce Lane C operations ([#694](https://github.com/dunay2/dvt/issues/694)) ([c44c43f](https://github.com/dunay2/dvt/commit/c44c43fabab2af0d7d6f31e48a09809e6264e3ac))
* **api:** Guarantee canonical planRef payload for plan preview and import ([#801](https://github.com/dunay2/dvt/issues/801)) ([b32e25e](https://github.com/dunay2/dvt/commit/b32e25e098e3236baf9eef0ff4b291ea6e7c1751))
* **api:** Harden admin route contract coverage and task decomposition ([#764](https://github.com/dunay2/dvt/issues/764)) ([5250fcb](https://github.com/dunay2/dvt/commit/5250fcb660cc364942aff1a1570fc3e3834b1fcb))
* **api:** Harden admin route test typing and schema contract coverage ([#759](https://github.com/dunay2/dvt/issues/759)) ([1659f12](https://github.com/dunay2/dvt/commit/1659f12348ef1ac686694f8d1461e7773a0f5a28))
* **api:** Harden plan preview manifest errors and integration QA evidence ([#822](https://github.com/dunay2/dvt/issues/822)) ([1ba10f4](https://github.com/dunay2/dvt/commit/1ba10f4591f48cbc6fa54947813836a55b8b03a4))
* **api:** Harden planner-backed startRun validation and evidence ([#541](https://github.com/dunay2/dvt/issues/541)) ([6ffc260](https://github.com/dunay2/dvt/commit/6ffc260e7e60f38ae373117f1efe85cd97f6b635))
* **api:** Harden RC-D1 health runtime watchdog and QA closure ([#555](https://github.com/dunay2/dvt/issues/555)) ([681c27c](https://github.com/dunay2/dvt/commit/681c27c0131d1ebccedf5ddceb35f9661125490c))
* **api:** Harden snapshot staleness and retention integration ([#688](https://github.com/dunay2/dvt/issues/688)) ([1fb5923](https://github.com/dunay2/dvt/commit/1fb5923a66cb00574c22590504bdb8e5a1287adc))
* **api:** Make fallback writes atomic ([#583](https://github.com/dunay2/dvt/issues/583)) ([5760fcf](https://github.com/dunay2/dvt/commit/5760fcf20fdfb0b352c40ebc32fdf97b7f721a64))
* **api:** Map missing startRun adapter to 422 ([#480](https://github.com/dunay2/dvt/issues/480)) ([470d994](https://github.com/dunay2/dvt/commit/470d99468d117f7b9de335325cd6eea3f3a09c11))
* **api:** Remove legacy StepCompleted materialization payload support ([#960](https://github.com/dunay2/dvt/issues/960)) ([42a3c87](https://github.com/dunay2/dvt/commit/42a3c87daeeb5d6ef00eed60b7ef558758959bf7))
* **api:** Restore manifestRef as production planner path ([#719](https://github.com/dunay2/dvt/issues/719)) ([044a80c](https://github.com/dunay2/dvt/commit/044a80c94649c8d6b5c3538bbffe0fa80d3de34e))
* **api:** split startRun route parser ([#580](https://github.com/dunay2/dvt/issues/580)) ([8abd9d6](https://github.com/dunay2/dvt/commit/8abd9d638896d5793ceaaf57d14bdb383a04794d))
* **ci:** Harden workspace prebuild chains ([#485](https://github.com/dunay2/dvt/issues/485)) ([91fc13a](https://github.com/dunay2/dvt/commit/91fc13ac2793257d33bdca8574e556fdebb1bbc0))
* **ci:** Lock platform baseline ([#499](https://github.com/dunay2/dvt/issues/499)) ([fd8261a](https://github.com/dunay2/dvt/commit/fd8261ab78d84d2b5dda5a3db242dd0e78e1d05b))
* **ci:** Restore mainline CI traceability and test gates ([#978](https://github.com/dunay2/dvt/issues/978)) ([6c7a3a1](https://github.com/dunay2/dvt/commit/6c7a3a155f4100ab947021301fb38d44b7e2bd24))
* **ci:** Workflow correctness and efficiency improvements ([#612](https://github.com/dunay2/dvt/issues/612)) ([e2f3b7b](https://github.com/dunay2/dvt/commit/e2f3b7b607249abbc124c1be0d3094fe672e5a66))
* **contracts:** Close boundary hardening and canonicalize risk records ([#892](https://github.com/dunay2/dvt/issues/892)) ([94ca7ff](https://github.com/dunay2/dvt/commit/94ca7ff835ea62bf416ecc0d1161b5e907b94272))
* **contracts:** Harden execution plan and signal contract boundaries ([#826](https://github.com/dunay2/dvt/issues/826)) ([a7a116e](https://github.com/dunay2/dvt/commit/a7a116eb31b70e0cc795e76958fe220a8b33da21))
* **contracts:** Harden planner boundary validation ([#530](https://github.com/dunay2/dvt/issues/530)) ([a6f8e22](https://github.com/dunay2/dvt/commit/a6f8e2240f6a104e501e8990adddf9f819f0be8c))
* **contracts:** Harden S08 plan-store contract boundaries ([#741](https://github.com/dunay2/dvt/issues/741)) ([582312d](https://github.com/dunay2/dvt/commit/582312d23c373096870be944a191fb1561e17687))
* **contracts:** Version WorkflowSnapshot and rebuild stale snapshots ([#798](https://github.com/dunay2/dvt/issues/798)) ([2c41871](https://github.com/dunay2/dvt/commit/2c41871a86e490f8eecb1dbd4fff651f738b50ce))
* **deps:** Align adapter dependency graphs ([#503](https://github.com/dunay2/dvt/issues/503)) ([1775dfb](https://github.com/dunay2/dvt/commit/1775dfbb02762e08a51ab880d2d12f0930c9952f))
* **deps:** Make tslib explicit runtime helper ([#500](https://github.com/dunay2/dvt/issues/500)) ([a7e202a](https://github.com/dunay2/dvt/commit/a7e202a2ce193d9988876d383e6a43c6a49a3f5e))
* **deps:** Remove deprecated baseUrl from tsconfig chain ([#760](https://github.com/dunay2/dvt/issues/760)) ([98b7a25](https://github.com/dunay2/dvt/commit/98b7a25457f44bd7f3edf02b5d506392cb6ee5db))
* **deps:** Synchronize fix 807 on main ([#850](https://github.com/dunay2/dvt/issues/850)) ([f804109](https://github.com/dunay2/dvt/commit/f80410908defc77b59f8823c786f8c6e04b54eaa))
* **docs:** Fix docs sync drift at source ([#733](https://github.com/dunay2/dvt/issues/733)) ([4734154](https://github.com/dunay2/dvt/commit/47341545560a41f5af1478ac799e90e81617e8ac))
* **docs:** Restore RC-F1 note and PR [#605](https://github.com/dunay2/dvt/issues/605) link lost in cherry-pick ([#608](https://github.com/dunay2/dvt/issues/608)) ([0585bb6](https://github.com/dunay2/dvt/commit/0585bb6979eec822fee00d4ef398d284a0e31b4e))
* **engine:** Align trace context and provider ref semantics ([#881](https://github.com/dunay2/dvt/issues/881)) ([bda7938](https://github.com/dunay2/dvt/commit/bda7938cc72dd77cb15500c5466324c8bdcda74b))
* **engine:** Downgrade ESLint to v9 ([#720](https://github.com/dunay2/dvt/issues/720)) ([2cd2ddd](https://github.com/dunay2/dvt/commit/2cd2ddd3536a1df0f149637809ea493de0c79ad9))
* **engine:** Emit markResolved warning when metric sink fails ([#553](https://github.com/dunay2/dvt/issues/553)) ([e509b46](https://github.com/dunay2/dvt/commit/e509b462be27c2ecfc58ad4eecadadca55db2939))
* **engine:** Enforce success-only materialization reads ([#914](https://github.com/dunay2/dvt/issues/914)) ([98418ea](https://github.com/dunay2/dvt/commit/98418ea8e633b4c99ae09833f16bdcc4cdebefe3))
* **engine:** Harden markResolved observability and close RC-A5 QA findings ([#549](https://github.com/dunay2/dvt/issues/549)) ([28d8922](https://github.com/dunay2/dvt/commit/28d8922efe2edf114ad4f41cf428c4d82fc92309))
* **engine:** Harden RC-A5 markResolved observability failure handling ([#554](https://github.com/dunay2/dvt/issues/554)) ([5d891c5](https://github.com/dunay2/dvt/commit/5d891c5796abea6eeada942a4c7a1c60477ef895))
* **engine:** Harden run-event envelope payloadVersion gating ([#734](https://github.com/dunay2/dvt/issues/734)) ([3e660d5](https://github.com/dunay2/dvt/commit/3e660d52186660a531dd316f4042aeffa807f3e3))
* **engine:** Harden signal guard against stale snapshots ([#864](https://github.com/dunay2/dvt/issues/864)) ([00299a2](https://github.com/dunay2/dvt/commit/00299a2af2c802dd09ead42e391c0c1d5fe5b321))
* **engine:** Preserve step-kind registry and plan fingerprint wiring ([#815](https://github.com/dunay2/dvt/issues/815)) ([a054d3a](https://github.com/dunay2/dvt/commit/a054d3a5a4a35c93e69220d2c49c978864b23ff3))
* **engine:** Reconcile provider run id after pre-bootstrap start ([#497](https://github.com/dunay2/dvt/issues/497)) ([e356625](https://github.com/dunay2/dvt/commit/e356625c3010d1b1037233d71391204262442c4f))
* **engine:** Reinstate plan hash validation and guard Temporal start payloads ([#820](https://github.com/dunay2/dvt/issues/820)) ([6015290](https://github.com/dunay2/dvt/commit/60152907d3d44169fc0f25eb49e8fcbf7c963355))
* **engine:** Restore resolved intent observability ([#860](https://github.com/dunay2/dvt/issues/860)) ([166131e](https://github.com/dunay2/dvt/commit/166131ed7d810fb42d6540ace6464c107ecbb106))
* **engine:** Split resolved and cancelled intent reconciliation outcomes ([#858](https://github.com/dunay2/dvt/issues/858)) ([6a6b6af](https://github.com/dunay2/dvt/commit/6a6b6af8417225acfbde9be022e6fabe9c2943b3))
* **engine:** Use staleness query to avoid signal guard event scans ([#867](https://github.com/dunay2/dvt/issues/867)) ([304222e](https://github.com/dunay2/dvt/commit/304222ea15649c5e4e7009adbd014177e2364143))
* **planner:** Sort manifest node keys for deterministic graph derivation ([#843](https://github.com/dunay2/dvt/issues/843)) ([02f6ce3](https://github.com/dunay2/dvt/commit/02f6ce3933b667d1cf0113f04feb8de77082cb42))
* **planner:** Update determinism vector hash after plan version canonicalization ([#697](https://github.com/dunay2/dvt/issues/697)) ([016c95c](https://github.com/dunay2/dvt/commit/016c95c89c35a037327e467a1dbe9eaa3ce7e279))
* **planner:** Use binary manifest node ordering ([#849](https://github.com/dunay2/dvt/issues/849)) ([216534e](https://github.com/dunay2/dvt/commit/216534e4992e3d741be72f09e31fb7786f6e2a1b))
* **state-store:** Build dependency graph before tests ([#618](https://github.com/dunay2/dvt/issues/618)) ([04e3796](https://github.com/dunay2/dvt/commit/04e3796bcf39607289dc15d8249dbc8e5d88045d))
* **state-store:** Harden archive lifecycle helper validation ([#521](https://github.com/dunay2/dvt/issues/521)) ([1d5fa74](https://github.com/dunay2/dvt/commit/1d5fa746bf04f2585e1a6317273661c77e69060e))
* **state-store:** Harden archive object store adapters and lane planning updates ([#667](https://github.com/dunay2/dvt/issues/667)) ([c4222cc](https://github.com/dunay2/dvt/commit/c4222cc723631a8a0b60d46667b98d26d060b97b))
* **state-store:** Harden intent store conflict semantics ([#475](https://github.com/dunay2/dvt/issues/475)) ([a2f2883](https://github.com/dunay2/dvt/commit/a2f2883b0c7528620b0871262c837b184c1be5b7))
* **state-store:** Harden retention export idempotency and runtime abort checks ([#659](https://github.com/dunay2/dvt/issues/659)) ([651292e](https://github.com/dunay2/dvt/commit/651292e9edf35887d99fc16666a4d42e65ea2f20))
* **state-store:** Preserve migration timeout semantics ([#473](https://github.com/dunay2/dvt/issues/473)) ([88d0190](https://github.com/dunay2/dvt/commit/88d01901b2a8363c3813e43cc6e457e690bc4b7f))
* **state-store:** Protect rollback disposal and retry timestamp idempotency ([#662](https://github.com/dunay2/dvt/issues/662)) ([ad9a030](https://github.com/dunay2/dvt/commit/ad9a03051f2ab668d5dd2374454105178452f28f))
* **temporal:** Accept first PostgreSQL runtime vertical ([#935](https://github.com/dunay2/dvt/issues/935)) ([8b8d76d](https://github.com/dunay2/dvt/commit/8b8d76d216422d434ab4c336a6071ee3c336bec0))
* **temporal:** Converge native cancel provider status ([#932](https://github.com/dunay2/dvt/issues/932)) ([ddde66e](https://github.com/dunay2/dvt/commit/ddde66ec6802f01289acdedfd423801b53748963))
* **temporal:** Harden PostgreSQL proof environment lifecycle ([#936](https://github.com/dunay2/dvt/issues/936)) ([8e01c6c](https://github.com/dunay2/dvt/commit/8e01c6c2bcbb6d1ea2be1843bd2f63aedc331e2e))
* **temporal:** Harden runtime safeguards and integration reliability ([#952](https://github.com/dunay2/dvt/issues/952)) ([74d4b44](https://github.com/dunay2/dvt/commit/74d4b44d23f6e268683319920c2378a512ad9a59))
* **temporal:** Remove projection dependencies from TemporalAdapter getRunStatus ([#718](https://github.com/dunay2/dvt/issues/718)) ([e479f2a](https://github.com/dunay2/dvt/commit/e479f2a186c2ad934d9ce3f4c88b1e6ca009ad84))
* **web:** Align diff review context with severity filter ([#908](https://github.com/dunay2/dvt/issues/908)) ([99e1ca2](https://github.com/dunay2/dvt/commit/99e1ca23e3940b98967f5d2070cfe6dd9379df70))
* **web:** Align empty canvas guidance with read-only state ([#957](https://github.com/dunay2/dvt/issues/957)) ([d5c5078](https://github.com/dunay2/dvt/commit/d5c5078cc5b4636a7407762dc43125fcb282c6f9))
* **web:** Bind persisted preview hash to planRef and add Cypress coverage ([#852](https://github.com/dunay2/dvt/issues/852)) ([a7a7510](https://github.com/dunay2/dvt/commit/a7a7510d3d2ca843f148ddc195f4b21df4d0ccad))
* **web:** Close F-04 QA findings and publish manuals ([#785](https://github.com/dunay2/dvt/issues/785)) ([c94a437](https://github.com/dunay2/dvt/commit/c94a437a7dc8fff354da9f12d112513b65e061af))
* **web:** Consume run result evidence only from snapshots ([#868](https://github.com/dunay2/dvt/issues/868)) ([087c12a](https://github.com/dunay2/dvt/commit/087c12a58c430ff0616610651ade08a7312f82a5))
* **web:** Cover calendar chevron through Calendar seam ([#877](https://github.com/dunay2/dvt/issues/877)) ([db69fbd](https://github.com/dunay2/dvt/commit/db69fbd1692eaddf8196fbb3411e739ca005341d))
* **web:** Ensure app services provider wraps router globally ([#797](https://github.com/dunay2/dvt/issues/797)) ([0589750](https://github.com/dunay2/dvt/commit/0589750e03ae94e9047a435856f56e11218c86dd))
* **web:** Expose snapshot hash in run workspace view ([#851](https://github.com/dunay2/dvt/issues/851)) ([40835a1](https://github.com/dunay2/dvt/commit/40835a13487fe9afde57850619c6149227c2878f))
* **web:** Handle all react-day-picker v9 chevron orientations ([#875](https://github.com/dunay2/dvt/issues/875)) ([fd7154a](https://github.com/dunay2/dvt/commit/fd7154a2d558d02c385f91f45d5b87ab4fb74d47))
* **web:** Harden canvas read-only state handling ([#913](https://github.com/dunay2/dvt/issues/913)) ([6c5c7e2](https://github.com/dunay2/dvt/commit/6c5c7e285c0860539f68ccb1bdb456c0c6b930c1))
* **web:** Harden frontend runtime seam boundaries ([#831](https://github.com/dunay2/dvt/issues/831)) ([fcec05c](https://github.com/dunay2/dvt/commit/fcec05ce5442416d28c3149eb031a23871179e7c))
* **web:** Harden Root provider ownership guard ([#836](https://github.com/dunay2/dvt/issues/836)) ([0df3dda](https://github.com/dunay2/dvt/commit/0df3dda3a01961bf0bba2497aa707905bfe3d029))
* **web:** Harden shell startup and route readiness ([#945](https://github.com/dunay2/dvt/issues/945)) ([5c68214](https://github.com/dunay2/dvt/commit/5c682140ff02113d710e2dae7f1134c64442d60a))
* **web:** Keep shell copy English and show active surface ([#948](https://github.com/dunay2/dvt/issues/948)) ([14d581c](https://github.com/dunay2/dvt/commit/14d581ca1349019afe925860ebb2153c94c59047))
* **web:** Move app service providers to app root ([#941](https://github.com/dunay2/dvt/issues/941)) ([0c3c9b9](https://github.com/dunay2/dvt/commit/0c3c9b9330e6c1553f97c21082c2b4f2f233efc9))
* **web:** Move DVT connection rules to owning plugin ([#955](https://github.com/dunay2/dvt/issues/955)) ([f6fe6f7](https://github.com/dunay2/dvt/commit/f6fe6f7bc6d84a212335e2e65adb4ee1aa4ccecd))
* **web:** Persist shell session context safely ([#956](https://github.com/dunay2/dvt/issues/956)) ([92163d2](https://github.com/dunay2/dvt/commit/92163d29e1678ef1d1cff3feefd132c3b4af5840))
* **web:** Preserve persisted preview run-start flow ([#865](https://github.com/dunay2/dvt/issues/865)) ([c674b08](https://github.com/dunay2/dvt/commit/c674b089776cc46d06fd2a10a5202f5440ac63c0))
* **web:** Refine shell bootstrap and workspace evidence model ([#947](https://github.com/dunay2/dvt/issues/947)) ([c13a410](https://github.com/dunay2/dvt/commit/c13a410485e7878d0638112cd358726aba57bc08))
* **web:** Remove duplicate mock workspace paths ([#833](https://github.com/dunay2/dvt/issues/833)) ([a458af7](https://github.com/dunay2/dvt/commit/a458af759925c76d1dab9a25fc7399b2d80f6bb3))
* **web:** Replace deprecated PlansService usage with IPlansPort ([#961](https://github.com/dunay2/dvt/issues/961)) ([06f22f7](https://github.com/dunay2/dvt/commit/06f22f7349c9fc137a933797373e7aa9fee20fcd))
* **web:** Scope DBT run queries and mark snapshot-only focused run ([#774](https://github.com/dunay2/dvt/issues/774)) ([c3659a7](https://github.com/dunay2/dvt/commit/c3659a74d16b5f7ad9f025d729280b05d730f4eb))
* **web:** Stabilize Cypress runtime contract tests in Docker ([#825](https://github.com/dunay2/dvt/issues/825)) ([31acb84](https://github.com/dunay2/dvt/commit/31acb845b9955d81883ac114cae9f46601ac4e7a))
* **web:** Stabilize local dev stack and app services context ([#943](https://github.com/dunay2/dvt/issues/943)) ([93c17ee](https://github.com/dunay2/dvt/commit/93c17ee44b537cab0392bf1752698c76549cf76c))
* **web:** Stabilize web tests and fix kafka proposal references ([#816](https://github.com/dunay2/dvt/issues/816)) ([9f5778b](https://github.com/dunay2/dvt/commit/9f5778bf3f6030a5f0ebfef495f610b4f5dbe66b))
* **web:** Unify Raven startup bootstrap and health gating ([#946](https://github.com/dunay2/dvt/issues/946)) ([ad3afc3](https://github.com/dunay2/dvt/commit/ad3afc399a67b9e5ed2afde04f007bf4cc40f19d))
* **web:** Use provider overrides in canvas controller tests ([#838](https://github.com/dunay2/dvt/issues/838)) ([91ef77a](https://github.com/dunay2/dvt/commit/91ef77a000e3d919fb592dde3cabd0bd7c1904b9))
* Wire reconciler watchdog health degradation ([#611](https://github.com/dunay2/dvt/issues/611)) ([3d11bf0](https://github.com/dunay2/dvt/commit/3d11bf0893c289668636c2fa70a065866c7cd802))


### Performance Improvements

* **state-store:** Use incremental replay for snapshot rebuilds ([#970](https://github.com/dunay2/dvt/issues/970)) ([49c73dd](https://github.com/dunay2/dvt/commit/49c73dda4b6ccdcbfac09c0ae329d126065cf158))

## [5.15.0](https://github.com/dunay2/dvt/compare/v5.14.0...v5.15.0) (2026-04-16)


### Features

* **api:** Add protected workspace graph-draft boundary ([#969](https://github.com/dunay2/dvt/issues/969)) ([f082d77](https://github.com/dunay2/dvt/commit/f082d77b6d2680b0399a782c9600e008873e7772))
* **api:** Expose run provenance linkage on status reads ([#918](https://github.com/dunay2/dvt/issues/918)) ([990d954](https://github.com/dunay2/dvt/commit/990d954b7aa968d2ac4a59f33076760107c6fab7))
* **contracts:** Formalize shared start-run boundary ([#916](https://github.com/dunay2/dvt/issues/916)) ([83070c1](https://github.com/dunay2/dvt/commit/83070c16f61d5ccdd00a79360ae7f904987c14c0))
* **contracts:** Freeze SQL-first preview boundary ([#934](https://github.com/dunay2/dvt/issues/934)) ([1508fe8](https://github.com/dunay2/dvt/commit/1508fe868e38c5b7156a46f49961e8aaacf0983c))
* **contracts:** Freeze workspace graph-draft persistence boundary ([#968](https://github.com/dunay2/dvt/issues/968)) ([9eaad20](https://github.com/dunay2/dvt/commit/9eaad2067d645e239175c4651ac9333be796dc50))
* **contracts:** Govern step retry policy in execution plans ([#917](https://github.com/dunay2/dvt/issues/917)) ([db5e213](https://github.com/dunay2/dvt/commit/db5e213af05dacafb3dad73fa514ec5390b5e3a3))
* **temporal:** Add production DBT worker host and binding hardening ([#951](https://github.com/dunay2/dvt/issues/951)) ([34669c6](https://github.com/dunay2/dvt/commit/34669c62270c7c520453543e1df9548c02f4bf71))
* **web:** Add canvas palette control and restore grid visibility ([#950](https://github.com/dunay2/dvt/issues/950)) ([c36d61d](https://github.com/dunay2/dvt/commit/c36d61d98f735b137cd01ecebb1ca9eddf90cacc))
* **web:** Close selection-scoped transformation authoring ([#958](https://github.com/dunay2/dvt/issues/958)) ([7e33d0c](https://github.com/dunay2/dvt/commit/7e33d0ce132b5dcd203cca58e1e61af8a28fbf9a))
* **web:** Compact shell chrome and canvas status ([#942](https://github.com/dunay2/dvt/issues/942)) ([717ce1e](https://github.com/dunay2/dvt/commit/717ce1e2f82661d6e12e326983e3cc8d666df965))
* **web:** Finalize TF-E1-C result UX ([#928](https://github.com/dunay2/dvt/issues/928)) ([d2b5551](https://github.com/dunay2/dvt/commit/d2b5551c2c119ef32c930e0c97b0f98d836fa540))
* **web:** Harden canvas authoring shell flows ([#954](https://github.com/dunay2/dvt/issues/954)) ([50a8505](https://github.com/dunay2/dvt/commit/50a85054a5890125e7824509cdf8ebb19f36fb6d))
* **web:** Persist transformation preview provenance before start-run ([#920](https://github.com/dunay2/dvt/issues/920)) ([f01f22e](https://github.com/dunay2/dvt/commit/f01f22ea96c2acd96fed01fc16983b2d22a20fff))


### Bug Fixes

* **api:** Add local dev stack startup helper and fix lineage worker build ([#939](https://github.com/dunay2/dvt/issues/939)) ([5d5ddc5](https://github.com/dunay2/dvt/commit/5d5ddc5df0b7eb23d840a277f0a1068daf8d37b1))
* **api:** Remove legacy StepCompleted materialization payload support ([#960](https://github.com/dunay2/dvt/issues/960)) ([42a3c87](https://github.com/dunay2/dvt/commit/42a3c87daeeb5d6ef00eed60b7ef558758959bf7))
* **contracts:** Close boundary hardening and canonicalize risk records ([#892](https://github.com/dunay2/dvt/issues/892)) ([94ca7ff](https://github.com/dunay2/dvt/commit/94ca7ff835ea62bf416ecc0d1161b5e907b94272))
* **engine:** Enforce success-only materialization reads ([#914](https://github.com/dunay2/dvt/issues/914)) ([98418ea](https://github.com/dunay2/dvt/commit/98418ea8e633b4c99ae09833f16bdcc4cdebefe3))
* **temporal:** Accept first PostgreSQL runtime vertical ([#935](https://github.com/dunay2/dvt/issues/935)) ([8b8d76d](https://github.com/dunay2/dvt/commit/8b8d76d216422d434ab4c336a6071ee3c336bec0))
* **temporal:** Converge native cancel provider status ([#932](https://github.com/dunay2/dvt/issues/932)) ([ddde66e](https://github.com/dunay2/dvt/commit/ddde66ec6802f01289acdedfd423801b53748963))
* **temporal:** Harden PostgreSQL proof environment lifecycle ([#936](https://github.com/dunay2/dvt/issues/936)) ([8e01c6c](https://github.com/dunay2/dvt/commit/8e01c6c2bcbb6d1ea2be1843bd2f63aedc331e2e))
* **temporal:** Harden runtime safeguards and integration reliability ([#952](https://github.com/dunay2/dvt/issues/952)) ([74d4b44](https://github.com/dunay2/dvt/commit/74d4b44d23f6e268683319920c2378a512ad9a59))
* **web:** Align diff review context with severity filter ([#908](https://github.com/dunay2/dvt/issues/908)) ([99e1ca2](https://github.com/dunay2/dvt/commit/99e1ca23e3940b98967f5d2070cfe6dd9379df70))
* **web:** Align empty canvas guidance with read-only state ([#957](https://github.com/dunay2/dvt/issues/957)) ([d5c5078](https://github.com/dunay2/dvt/commit/d5c5078cc5b4636a7407762dc43125fcb282c6f9))
* **web:** Harden canvas read-only state handling ([#913](https://github.com/dunay2/dvt/issues/913)) ([6c5c7e2](https://github.com/dunay2/dvt/commit/6c5c7e285c0860539f68ccb1bdb456c0c6b930c1))
* **web:** Harden shell startup and route readiness ([#945](https://github.com/dunay2/dvt/issues/945)) ([5c68214](https://github.com/dunay2/dvt/commit/5c682140ff02113d710e2dae7f1134c64442d60a))
* **web:** Keep shell copy English and show active surface ([#948](https://github.com/dunay2/dvt/issues/948)) ([14d581c](https://github.com/dunay2/dvt/commit/14d581ca1349019afe925860ebb2153c94c59047))
* **web:** Move app service providers to app root ([#941](https://github.com/dunay2/dvt/issues/941)) ([0c3c9b9](https://github.com/dunay2/dvt/commit/0c3c9b9330e6c1553f97c21082c2b4f2f233efc9))
* **web:** Move DVT connection rules to owning plugin ([#955](https://github.com/dunay2/dvt/issues/955)) ([f6fe6f7](https://github.com/dunay2/dvt/commit/f6fe6f7bc6d84a212335e2e65adb4ee1aa4ccecd))
* **web:** Persist shell session context safely ([#956](https://github.com/dunay2/dvt/issues/956)) ([92163d2](https://github.com/dunay2/dvt/commit/92163d29e1678ef1d1cff3feefd132c3b4af5840))
* **web:** Refine shell bootstrap and workspace evidence model ([#947](https://github.com/dunay2/dvt/issues/947)) ([c13a410](https://github.com/dunay2/dvt/commit/c13a410485e7878d0638112cd358726aba57bc08))
* **web:** Replace deprecated PlansService usage with IPlansPort ([#961](https://github.com/dunay2/dvt/issues/961)) ([06f22f7](https://github.com/dunay2/dvt/commit/06f22f7349c9fc137a933797373e7aa9fee20fcd))
* **web:** Stabilize local dev stack and app services context ([#943](https://github.com/dunay2/dvt/issues/943)) ([93c17ee](https://github.com/dunay2/dvt/commit/93c17ee44b537cab0392bf1752698c76549cf76c))
* **web:** Unify Raven startup bootstrap and health gating ([#946](https://github.com/dunay2/dvt/issues/946)) ([ad3afc3](https://github.com/dunay2/dvt/commit/ad3afc399a67b9e5ed2afde04f007bf4cc40f19d))

## [5.15.0](https://github.com/dunay2/dvt/compare/v5.14.0...v5.15.0) (2026-04-13)

### Features

* **api:** Expose run provenance linkage on status reads ([#918](https://github.com/dunay2/dvt/issues/918)) ([990d954](https://github.com/dunay2/dvt/commit/990d954b7aa968d2ac4a59f33076760107c6fab7))
* **contracts:** Formalize shared start-run boundary ([#916](https://github.com/dunay2/dvt/issues/916)) ([83070c1](https://github.com/dunay2/dvt/commit/83070c16f61d5ccdd00a79360ae7f904987c14c0))
* **contracts:** Govern step retry policy in execution plans ([#917](https://github.com/dunay2/dvt/issues/917)) ([db5e213](https://github.com/dunay2/dvt/commit/db5e213af05dacafb3dad73fa514ec5390b5e3a3))
* **web:** Finalize TF-E1-C result UX ([#928](https://github.com/dunay2/dvt/issues/928)) ([d2b5551](https://github.com/dunay2/dvt/commit/d2b5551c2c119ef32c930e0c97b0f98d836fa540))
* **web:** Persist transformation preview provenance before start-run ([#920](https://github.com/dunay2/dvt/issues/920)) ([f01f22e](https://github.com/dunay2/dvt/commit/f01f22ea96c2acd96fed01fc16983b2d22a20fff))

### Bug Fixes

* **contracts:** Close boundary hardening and canonicalize risk records ([#892](https://github.com/dunay2/dvt/issues/892)) ([94ca7ff](https://github.com/dunay2/dvt/commit/94ca7ff835ea62bf416ecc0d1161b5e907b94272))
* **engine:** Enforce success-only materialization reads ([#914](https://github.com/dunay2/dvt/issues/914)) ([98418ea](https://github.com/dunay2/dvt/commit/98418ea8e633b4c99ae09833f16bdcc4cdebefe3))
* **web:** Align diff review context with severity filter ([#908](https://github.com/dunay2/dvt/issues/908)) ([99e1ca2](https://github.com/dunay2/dvt/commit/99e1ca23e3940b98967f5d2070cfe6dd9379df70))
* **web:** Harden canvas read-only state handling ([#913](https://github.com/dunay2/dvt/issues/913)) ([6c5c7e2](https://github.com/dunay2/dvt/commit/6c5c7e285c0860539f68ccb1bdb456c0c6b930c1))

## [5.14.0](https://github.com/dunay2/dvt/compare/v5.13.0...v5.14.0) (2026-04-09)

### Features

* **api:** Align preview profile contract and graph validation ([#863](https://github.com/dunay2/dvt/issues/863)) ([abd1411](https://github.com/dunay2/dvt/commit/abd1411613be6cc963c3ff148597dd9d10c6b114))
* **api:** Expose run read evidence with attempt-safe diagnostics ([#883](https://github.com/dunay2/dvt/issues/883)) ([1ecdba4](https://github.com/dunay2/dvt/commit/1ecdba4603a120175157926662a3316ddf7e3aa5))
* **web:** Add explicit transformation canvas strategy mode ([#862](https://github.com/dunay2/dvt/issues/862)) ([3d91f28](https://github.com/dunay2/dvt/commit/3d91f28fedbe6f972d0ba2c646ae46b055f04876))
* **web:** Expose run execution provenance in run workspace ([#859](https://github.com/dunay2/dvt/issues/859)) ([2ac521e](https://github.com/dunay2/dvt/commit/2ac521ef5d9ef0653c62ee59deaf0548848f8c19))
* **web:** Expose transformation authoring mode in canvas toolbar ([#866](https://github.com/dunay2/dvt/issues/866)) ([6055190](https://github.com/dunay2/dvt/commit/60551903ee32f05b3fdb6e47dea5ba54470e1ef5))
* **web:** Normalize query key ownership for shell health and runs ([#853](https://github.com/dunay2/dvt/issues/853)) ([7d88c7c](https://github.com/dunay2/dvt/commit/7d88c7c4d1701765a35bce97c3cac9700e9ecf91))
* **web:** Standardize query boundaries for operator views ([#869](https://github.com/dunay2/dvt/issues/869)) ([6cbfed1](https://github.com/dunay2/dvt/commit/6cbfed1f09ca765ac38c97a5303dc1d92434c7f5))

### Bug Fixes

* **api:** Build workspace dependencies before dev startup ([#854](https://github.com/dunay2/dvt/issues/854)) ([fc4a62c](https://github.com/dunay2/dvt/commit/fc4a62c6c6ba3273ebee9684b591a5f0a188f71b))
* **engine:** Align trace context and provider ref semantics ([#881](https://github.com/dunay2/dvt/issues/881)) ([bda7938](https://github.com/dunay2/dvt/commit/bda7938cc72dd77cb15500c5466324c8bdcda74b))
* **engine:** Harden signal guard against stale snapshots ([#864](https://github.com/dunay2/dvt/issues/864)) ([00299a2](https://github.com/dunay2/dvt/commit/00299a2af2c802dd09ead42e391c0c1d5fe5b321))
* **engine:** Restore resolved intent observability ([#860](https://github.com/dunay2/dvt/issues/860)) ([166131e](https://github.com/dunay2/dvt/commit/166131ed7d810fb42d6540ace6464c107ecbb106))
* **engine:** Split resolved and cancelled intent reconciliation outcomes ([#858](https://github.com/dunay2/dvt/issues/858)) ([6a6b6af](https://github.com/dunay2/dvt/commit/6a6b6af8417225acfbde9be022e6fabe9c2943b3))
* **engine:** Use staleness query to avoid signal guard event scans ([#867](https://github.com/dunay2/dvt/issues/867)) ([304222e](https://github.com/dunay2/dvt/commit/304222ea15649c5e4e7009adbd014177e2364143))
* **web:** Consume run result evidence only from snapshots ([#868](https://github.com/dunay2/dvt/issues/868)) ([087c12a](https://github.com/dunay2/dvt/commit/087c12a58c430ff0616610651ade08a7312f82a5))
* **web:** Cover calendar chevron through Calendar seam ([#877](https://github.com/dunay2/dvt/issues/877)) ([db69fbd](https://github.com/dunay2/dvt/commit/db69fbd1692eaddf8196fbb3411e739ca005341d))
* **web:** Handle all react-day-picker v9 chevron orientations ([#875](https://github.com/dunay2/dvt/issues/875)) ([fd7154a](https://github.com/dunay2/dvt/commit/fd7154a2d558d02c385f91f45d5b87ab4fb74d47))
* **web:** Preserve persisted preview run-start flow ([#865](https://github.com/dunay2/dvt/issues/865)) ([c674b08](https://github.com/dunay2/dvt/commit/c674b089776cc46d06fd2a10a5202f5440ac63c0))

## [5.13.0](https://github.com/dunay2/dvt/compare/v5.12.0...v5.13.0) (2026-04-08)

### Features

* **engine:** Add dedicated recover-run command boundary ([#841](https://github.com/dunay2/dvt/issues/841)) ([6ca5def](https://github.com/dunay2/dvt/commit/6ca5def47c602bb2f1dcafddbf5b96927bfec48a))
* **web:** Enforce TF-E1-A node composition constraints ([#848](https://github.com/dunay2/dvt/issues/848)) ([d41badd](https://github.com/dunay2/dvt/commit/d41badd604ed1e7d3efa742514bbbb42f8a61a7d))

### Bug Fixes

* **adapters:** Snapshot step-activity registry for deterministic dispatch ([#846](https://github.com/dunay2/dvt/issues/846)) ([6922b49](https://github.com/dunay2/dvt/commit/6922b49fb36a1d171744a27748263eb9c33e5b0e))
* **planner:** Use binary manifest node ordering ([#849](https://github.com/dunay2/dvt/issues/849)) ([216534e](https://github.com/dunay2/dvt/commit/216534e4992e3d741be72f09e31fb7786f6e2a1b))
* **web:** Bind persisted preview hash to planRef and add Cypress coverage ([#852](https://github.com/dunay2/dvt/issues/852)) ([a7a7510](https://github.com/dunay2/dvt/commit/a7a7510d3d2ca843f148ddc195f4b21df4d0ccad))
* **web:** Expose snapshot hash in run workspace view ([#851](https://github.com/dunay2/dvt/issues/851)) ([40835a1](https://github.com/dunay2/dvt/commit/40835a13487fe9afde57850619c6149227c2878f))

## [5.12.0](https://github.com/dunay2/dvt/compare/v5.11.0...v5.12.0) (2026-04-08)

### Features

* **engine:** Separate retry-run recovery from step-level signals ([#840](https://github.com/dunay2/dvt/issues/840)) ([87bc79a](https://github.com/dunay2/dvt/commit/87bc79af83f339314b2aea82947e1a2eb72c8333))
* **web:** Advance TF-E1 end-to-end run flow ([#845](https://github.com/dunay2/dvt/issues/845)) ([bb71527](https://github.com/dunay2/dvt/commit/bb715276f345c5975c837b04a1a8bf8eb72f7ea6))
* **web:** Harden transformation flow and align F-23 docs ([#839](https://github.com/dunay2/dvt/issues/839)) ([72a2035](https://github.com/dunay2/dvt/commit/72a203594b5a3bee943fe544c0449d11aca6aa05))
* **web:** Surface snapshot hash in run workspace ([#844](https://github.com/dunay2/dvt/issues/844)) ([71d79ea](https://github.com/dunay2/dvt/commit/71d79ea9a88d8af04c9231bdfa9e3a10c9a867a5))

### Bug Fixes

* **contracts:** Harden execution plan and signal contract boundaries ([#826](https://github.com/dunay2/dvt/issues/826)) ([a7a116e](https://github.com/dunay2/dvt/commit/a7a116eb31b70e0cc795e76958fe220a8b33da21))
* **planner:** Sort manifest node keys for deterministic graph derivation ([#843](https://github.com/dunay2/dvt/issues/843)) ([02f6ce3](https://github.com/dunay2/dvt/commit/02f6ce3933b667d1cf0113f04feb8de77082cb42))
* **web:** Harden frontend runtime seam boundaries ([#831](https://github.com/dunay2/dvt/issues/831)) ([fcec05c](https://github.com/dunay2/dvt/commit/fcec05ce5442416d28c3149eb031a23871179e7c))
* **web:** Harden Root provider ownership guard ([#836](https://github.com/dunay2/dvt/issues/836)) ([0df3dda](https://github.com/dunay2/dvt/commit/0df3dda3a01961bf0bba2497aa707905bfe3d029))
* **web:** Remove duplicate mock workspace paths ([#833](https://github.com/dunay2/dvt/issues/833)) ([a458af7](https://github.com/dunay2/dvt/commit/a458af759925c76d1dab9a25fc7399b2d80f6bb3))
* **web:** Use provider overrides in canvas controller tests ([#838](https://github.com/dunay2/dvt/issues/838)) ([91ef77a](https://github.com/dunay2/dvt/commit/91ef77a000e3d919fb592dde3cabd0bd7c1904b9))

## [5.11.0](https://github.com/dunay2/dvt/compare/v5.10.0...v5.11.0) (2026-04-07)

### Features

* **engine:** Centralize plan integrity verification at engine entry ([#819](https://github.com/dunay2/dvt/issues/819)) ([1aab09d](https://github.com/dunay2/dvt/commit/1aab09d6ecaf50cc1a48d60a78192bdee36f995e))
* **planner:** Generalize runtime boundaries and planner hardening ([#813](https://github.com/dunay2/dvt/issues/813)) ([a9b5043](https://github.com/dunay2/dvt/commit/a9b50435fc6271405a17ecec352fcb0fa0e33a87))
* **planner:** Generalize runtime boundaries and planner hardening ([#814](https://github.com/dunay2/dvt/issues/814)) ([f555d2a](https://github.com/dunay2/dvt/commit/f555d2ae4591cbf1cceb6bfcc4c0776571b436fc))
* **web:** Add live run console terminal ([#811](https://github.com/dunay2/dvt/issues/811)) ([c51dbe2](https://github.com/dunay2/dvt/commit/c51dbe2fc5bc78790710dbac36462ee2597fbbb5))
* **web:** Add workspace code explorer view ([#812](https://github.com/dunay2/dvt/issues/812)) ([37ddc68](https://github.com/dunay2/dvt/commit/37ddc68a953f4414079a913576c9dfba30982852))
* **web:** Embed Monaco review surfaces and align runtime capabilities ([#809](https://github.com/dunay2/dvt/issues/809)) ([d976226](https://github.com/dunay2/dvt/commit/d9762261cd7e8e98a51747c19933a5ea1804a4b1))
* **web:** Harden transformation flow and align F-23 docs ([#817](https://github.com/dunay2/dvt/issues/817)) ([dcd46af](https://github.com/dunay2/dvt/commit/dcd46af99d7983d15f3e0a9f77bc729b4ad55638))

### Bug Fixes

* **api:** Harden plan preview manifest errors and integration QA evidence ([#822](https://github.com/dunay2/dvt/issues/822)) ([1ba10f4](https://github.com/dunay2/dvt/commit/1ba10f4591f48cbc6fa54947813836a55b8b03a4))
* **engine:** Preserve step-kind registry and plan fingerprint wiring ([#815](https://github.com/dunay2/dvt/issues/815)) ([a054d3a](https://github.com/dunay2/dvt/commit/a054d3a5a4a35c93e69220d2c49c978864b23ff3))
* **engine:** Reinstate plan hash validation and guard Temporal start payloads ([#820](https://github.com/dunay2/dvt/issues/820)) ([6015290](https://github.com/dunay2/dvt/commit/60152907d3d44169fc0f25eb49e8fcbf7c963355))
* **web:** Stabilize Cypress runtime contract tests in Docker ([#825](https://github.com/dunay2/dvt/issues/825)) ([31acb84](https://github.com/dunay2/dvt/commit/31acb845b9955d81883ac114cae9f46601ac4e7a))
* **web:** Stabilize web tests and fix kafka proposal references ([#816](https://github.com/dunay2/dvt/issues/816)) ([9f5778b](https://github.com/dunay2/dvt/commit/9f5778bf3f6030a5f0ebfef495f610b4f5dbe66b))

## [5.10.0](https://github.com/dunay2/dvt/compare/v5.9.0...v5.10.0) (2026-04-05)

### Features

* **ci:** Add AR-C2 evidence collector MVP command ([#789](https://github.com/dunay2/dvt/issues/789)) ([f6ae619](https://github.com/dunay2/dvt/commit/f6ae619f90afc7bc91564609ce4c86d6630cb47c))
* **planner:** Add stepTypeConfig validation for plan verifier ([#795](https://github.com/dunay2/dvt/issues/795)) ([3d0cd66](https://github.com/dunay2/dvt/commit/3d0cd66f62c455607476bd4d710692336c3d722b))
* **planner:** Complete MW-A2 policy-first QA closure ([#800](https://github.com/dunay2/dvt/issues/800)) ([c081750](https://github.com/dunay2/dvt/commit/c0817503a1e41ab90945c3aa5c1562f3a6cba06e))

### Bug Fixes

* **adapters:** Align pending cancel flow and plan-store canonical persistence ([#802](https://github.com/dunay2/dvt/issues/802)) ([9cea707](https://github.com/dunay2/dvt/commit/9cea707841372fd989987e8f8b937cdb98f3cf81))
* **adapters:** Close S19-F1-C snapshot queue closure evidence ([#790](https://github.com/dunay2/dvt/issues/790)) ([358c2c6](https://github.com/dunay2/dvt/commit/358c2c65502c219e9f24f36aadd1d3fa5fcc958f))
* **adapters:** Harden outbox worker startup abort handling and add manuals ([#794](https://github.com/dunay2/dvt/issues/794)) ([e4d1848](https://github.com/dunay2/dvt/commit/e4d184888cd6d9d72d6ba72375781acd00f792ce))
* **api:** Enforce explicit admin RBAC for maintenance routes ([#792](https://github.com/dunay2/dvt/issues/792)) ([92ce493](https://github.com/dunay2/dvt/commit/92ce49389bb0f35c38dad1620b96f16d17f5d12a))
* **api:** Guarantee canonical planRef payload for plan preview and import ([#801](https://github.com/dunay2/dvt/issues/801)) ([b32e25e](https://github.com/dunay2/dvt/commit/b32e25e098e3236baf9eef0ff4b291ea6e7c1751))
* **contracts:** Version WorkflowSnapshot and rebuild stale snapshots ([#798](https://github.com/dunay2/dvt/issues/798)) ([2c41871](https://github.com/dunay2/dvt/commit/2c41871a86e490f8eecb1dbd4fff651f738b50ce))
* **web:** Ensure app services provider wraps router globally ([#797](https://github.com/dunay2/dvt/issues/797)) ([0589750](https://github.com/dunay2/dvt/commit/0589750e03ae94e9047a435856f56e11218c86dd))

## [5.9.0](https://github.com/dunay2/dvt/compare/v5.8.0...v5.9.0) (2026-04-04)

### Features

* **adapters:** Alinea guards de transiciÃ³n y shape-checking en run-domain y adapter-postgres ([#779](https://github.com/dunay2/dvt/issues/779)) ([7c7986e](https://github.com/dunay2/dvt/commit/7c7986ee6e1537f3a0fcf5561e5db0729b163c35))
* **api:** Emit lane C SLA telemetry and align canonical manuals ([#772](https://github.com/dunay2/dvt/issues/772)) ([d952763](https://github.com/dunay2/dvt/commit/d9527637cc4a872bd31a214278395a7e3337c4c3))
* **engine:** Gobernanza y boundary pÃºblico para runExecutionContextRef y StepKind ([#781](https://github.com/dunay2/dvt/issues/781)) ([2ecd044](https://github.com/dunay2/dvt/commit/2ecd044b369aa1357f58a48413022254fb5d614d))
* **web:** Refactor canvas controller: modularizaciÃ³n, hardening y pruebas negativas ([#780](https://github.com/dunay2/dvt/issues/780)) ([58acb0d](https://github.com/dunay2/dvt/commit/58acb0d20b04b0920f40cd36535a01e20c0e8c9c))

### Bug Fixes

* **web:** Close F-04 QA findings and publish manuals ([#785](https://github.com/dunay2/dvt/issues/785)) ([c94a437](https://github.com/dunay2/dvt/commit/c94a437a7dc8fff354da9f12d112513b65e061af))
* **web:** Scope DBT run queries and mark snapshot-only focused run ([#774](https://github.com/dunay2/dvt/issues/774)) ([c3659a7](https://github.com/dunay2/dvt/commit/c3659a74d16b5f7ad9f025d729280b05d730f4eb))

## [5.8.0](https://github.com/dunay2/dvt/compare/v5.7.0...v5.8.0) (2026-04-04)

### Features

* **adapters:** Evolve Postgres plan store to three-part compatibility model ([#747](https://github.com/dunay2/dvt/issues/747)) ([efebb75](https://github.com/dunay2/dvt/commit/efebb75406b9efe6cc2baa324f3be1cd51f94f41))
* **contracts:** Adopt structured contract errors and SRP plan ([#749](https://github.com/dunay2/dvt/issues/749)) ([51b0918](https://github.com/dunay2/dvt/commit/51b091896cbb0b4f1e95b729b37fe0d7e32d4fab))
* **engine:** Harden run execution context boundary and publish engine derivation docs ([#763](https://github.com/dunay2/dvt/issues/763)) ([f36f134](https://github.com/dunay2/dvt/commit/f36f13480d077f67a83bd2b83a758c9155dbfe74))
* **web:** Harden F-04 data-source service boundary and track residual risks ([#768](https://github.com/dunay2/dvt/issues/768)) ([bc7ff66](https://github.com/dunay2/dvt/commit/bc7ff665826607d228d73cb44e5d52d5cf456a4b))

### Bug Fixes

* **api:** Enforce admin RBAC on rebuild snapshot route ([#762](https://github.com/dunay2/dvt/issues/762)) ([bf7bc08](https://github.com/dunay2/dvt/commit/bf7bc08de1c89a037af387484731d97665986c53))
* **api:** Harden admin route contract coverage and task decomposition ([#764](https://github.com/dunay2/dvt/issues/764)) ([5250fcb](https://github.com/dunay2/dvt/commit/5250fcb660cc364942aff1a1570fc3e3834b1fcb))
* **api:** Harden admin route test typing and schema contract coverage ([#759](https://github.com/dunay2/dvt/issues/759)) ([1659f12](https://github.com/dunay2/dvt/commit/1659f12348ef1ac686694f8d1461e7773a0f5a28))
* **deps:** Remove deprecated baseUrl from tsconfig chain ([#760](https://github.com/dunay2/dvt/issues/760)) ([98b7a25](https://github.com/dunay2/dvt/commit/98b7a25457f44bd7f3edf02b5d506392cb6ee5db))

## [5.7.0](https://github.com/dunay2/dvt/compare/v5.6.0...v5.7.0) (2026-04-03)

### Features

* **adapters:** Add artifacts-owned S08 plan-store read-write ports ([#745](https://github.com/dunay2/dvt/issues/745)) ([6ae354a](https://github.com/dunay2/dvt/commit/6ae354ad5a91c7e1c2129564bec05c08d4b6c877))

## [5.6.0](https://github.com/dunay2/dvt/compare/v5.5.0...v5.6.0) (2026-04-02)

### Features

* **ci:** Add shared preflight and PR log triage ([#729](https://github.com/dunay2/dvt/issues/729)) ([bdc4cd4](https://github.com/dunay2/dvt/commit/bdc4cd4a49d9e0452179e2e613ff2d348f3d7069))
* **web:** Add backend health banner and retry flow ([#739](https://github.com/dunay2/dvt/issues/739)) ([e3488c8](https://github.com/dunay2/dvt/commit/e3488c834ba8d14c9b698328ccd84718a7180501))
* **web:** Add shell health banner with retry countdown ([#740](https://github.com/dunay2/dvt/issues/740)) ([63688dd](https://github.com/dunay2/dvt/commit/63688ddde28823bd1f66ff68ca428dac8f802ebb))

### Bug Fixes

* **adapters:** Harden snapshot retry errors and fallback polling cadence ([#736](https://github.com/dunay2/dvt/issues/736)) ([cd84eef](https://github.com/dunay2/dvt/commit/cd84eefcddf4215ab452f6d7916fc92b4a4ec39c))
* **contracts:** Harden S08 plan-store contract boundaries ([#741](https://github.com/dunay2/dvt/issues/741)) ([582312d](https://github.com/dunay2/dvt/commit/582312d23c373096870be944a191fb1561e17687))
* **docs:** Fix docs sync drift at source ([#733](https://github.com/dunay2/dvt/issues/733)) ([4734154](https://github.com/dunay2/dvt/commit/47341545560a41f5af1478ac799e90e81617e8ac))
* **engine:** Harden run-event envelope payloadVersion gating ([#734](https://github.com/dunay2/dvt/issues/734)) ([3e660d5](https://github.com/dunay2/dvt/commit/3e660d52186660a531dd316f4042aeffa807f3e3))

## [5.5.0](https://github.com/dunay2/dvt/compare/v5.4.6...v5.5.0) (2026-04-01)

### Features

* **api:** Add startRun target-adapter registry wiring ([#727](https://github.com/dunay2/dvt/issues/727)) ([c39574b](https://github.com/dunay2/dvt/commit/c39574b7df1ed9b46c0eff9cf92feb0e32da6a0b))

## [5.4.6](https://github.com/dunay2/dvt/compare/v5.4.5...v5.4.6) (2026-04-01)

### Bug Fixes

* **api:** Restore manifestRef as production planner path ([#719](https://github.com/dunay2/dvt/issues/719)) ([044a80c](https://github.com/dunay2/dvt/commit/044a80c94649c8d6b5c3538bbffe0fa80d3de34e))
* **engine:** Downgrade ESLint to v9 ([#720](https://github.com/dunay2/dvt/issues/720)) ([2cd2ddd](https://github.com/dunay2/dvt/commit/2cd2ddd3536a1df0f149637809ea493de0c79ad9))

## [5.4.5](https://github.com/dunay2/dvt/compare/v5.4.4...v5.4.5) (2026-04-01)

### Bug Fixes

* **adapters:** Remove stringly run metadata errors ([#712](https://github.com/dunay2/dvt/issues/712)) ([91341f1](https://github.com/dunay2/dvt/commit/91341f130d01238a48769cd052ed9608b4a2098b))
* **temporal:** Remove projection dependencies from TemporalAdapter getRunStatus ([#718](https://github.com/dunay2/dvt/issues/718)) ([e479f2a](https://github.com/dunay2/dvt/commit/e479f2a186c2ad934d9ce3f4c88b1e6ca009ad84))

## [5.4.4](https://github.com/dunay2/dvt/compare/v5.4.3...v5.4.4) (2026-03-31)

### Bug Fixes

* **api:** Decouple run-command parser error plumbing and add negative tests ([#699](https://github.com/dunay2/dvt/issues/699)) ([132202c](https://github.com/dunay2/dvt/commit/132202cf49b8766a555b96206d2dc3efd1033063))

## [5.4.3](https://github.com/dunay2/dvt/compare/v5.4.2...v5.4.3) (2026-03-31)

### Bug Fixes

* **api:** Delay staleness telemetry until status lookup succeeds ([#702](https://github.com/dunay2/dvt/issues/702)) ([9ade772](https://github.com/dunay2/dvt/commit/9ade77247ce0ad17ab6260cd4108c3928ab46568))

## [5.4.2](https://github.com/dunay2/dvt/compare/v5.4.1...v5.4.2) (2026-03-31)

### Bug Fixes

* **adapters:** Handle snapshot claim ownership races across queue and worker ([#698](https://github.com/dunay2/dvt/issues/698)) ([bd804e8](https://github.com/dunay2/dvt/commit/bd804e82380d881d45878377176c593ad87d90bd))
* **api:** Generalize run-command parser errors and reinforce Lane C operations ([#694](https://github.com/dunay2/dvt/issues/694)) ([c44c43f](https://github.com/dunay2/dvt/commit/c44c43fabab2af0d7d6f31e48a09809e6264e3ac))

## [5.4.1](https://github.com/dunay2/dvt/compare/v5.4.0...v5.4.1) (2026-03-30)

### Bug Fixes

* **adapters:** Require explicit prod opt-in for filesystem retention ([#692](https://github.com/dunay2/dvt/issues/692)) ([f42b25d](https://github.com/dunay2/dvt/commit/f42b25df633e1e3b466c82a5b726f9daceb385ff))
* **api:** Align staleness telemetry wiring and null handling ([#690](https://github.com/dunay2/dvt/issues/690)) ([17f765c](https://github.com/dunay2/dvt/commit/17f765c490befbc00585d56ad5517aba42489bab))
* **api:** Harden snapshot staleness and retention integration ([#688](https://github.com/dunay2/dvt/issues/688)) ([1fb5923](https://github.com/dunay2/dvt/commit/1fb5923a66cb00574c22590504bdb8e5a1287adc))

## [5.4.0](https://github.com/dunay2/dvt/compare/v5.3.0...v5.4.0) (2026-03-30)

### Features

* **api:** Expose snapshot staleness in run status route ([#671](https://github.com/dunay2/dvt/issues/671)) ([8b16ee4](https://github.com/dunay2/dvt/commit/8b16ee481771ca8b5726c21bb4e18acacf4932cc))

## [5.3.0](https://github.com/dunay2/dvt/compare/v5.2.0...v5.3.0) (2026-03-30)

### Features

* **planner:** Add manifestRef cache in PlannerFacade ([#681](https://github.com/dunay2/dvt/issues/681)) ([8c32c89](https://github.com/dunay2/dvt/commit/8c32c89d661dab1b929900367466f34e8136e414))

### Bug Fixes

* **adapters:** Resolve merge conflicts for snapshot staleness ([#682](https://github.com/dunay2/dvt/issues/682)) ([8c96fbf](https://github.com/dunay2/dvt/commit/8c96fbf8d112dfce870e96894a2d88500a28bfb5))
* **api:** Expose snapshot staleness safely and harden boolean env parsing ([#680](https://github.com/dunay2/dvt/issues/680)) ([436eae0](https://github.com/dunay2/dvt/commit/436eae0ad3ccb63b264f562f4d2a21a683e20eff))

## [5.2.0](https://github.com/dunay2/dvt/compare/v5.1.2...v5.2.0) (2026-03-30)

### Features

* **adapters:** Add lineage DLQ alerting and automatic replay controls ([#672](https://github.com/dunay2/dvt/issues/672)) ([451a60f](https://github.com/dunay2/dvt/commit/451a60f6692c07095798b45ceab6af1556644bac))

## [5.1.2](https://github.com/dunay2/dvt/compare/v5.1.1...v5.1.2) (2026-03-30)

### Bug Fixes

* **adapters:** Harden retention archive destination and object-store checks ([#666](https://github.com/dunay2/dvt/issues/666)) ([a331c7d](https://github.com/dunay2/dvt/commit/a331c7d7ff308765065abc56f8b3b1a7ff44056e))
* **state-store:** Harden archive object store adapters and lane planning updates ([#667](https://github.com/dunay2/dvt/issues/667)) ([c4222cc](https://github.com/dunay2/dvt/commit/c4222cc723631a8a0b60d46667b98d26d060b97b))

## [5.1.1](https://github.com/dunay2/dvt/compare/v5.1.0...v5.1.1) (2026-03-29)

### Bug Fixes

* **state-store:** Protect rollback disposal and retry timestamp idempotency ([#662](https://github.com/dunay2/dvt/issues/662)) ([ad9a030](https://github.com/dunay2/dvt/commit/ad9a03051f2ab668d5dd2374454105178452f28f))

## [5.1.0](https://github.com/dunay2/dvt/compare/v5.0.2...v5.1.0) (2026-03-29)

### Features

* **web:** Set raven loading screen and favicon ([#657](https://github.com/dunay2/dvt/issues/657)) ([81bf074](https://github.com/dunay2/dvt/commit/81bf074d47392bd9db15d17169f67de7202fb332))

### Bug Fixes

* **state-store:** Harden retention export idempotency and runtime abort checks ([#659](https://github.com/dunay2/dvt/issues/659)) ([651292e](https://github.com/dunay2/dvt/commit/651292e9edf35887d99fc16666a4d42e65ea2f20))

## [5.0.2](https://github.com/dunay2/dvt/compare/v5.0.1...v5.0.2) (2026-03-28)

### Bug Fixes

* **api:** Align startRun facade result contract and HTTP mapping ([#650](https://github.com/dunay2/dvt/issues/650)) ([5ce6f28](https://github.com/dunay2/dvt/commit/5ce6f2814d3e9ccfc0a71535879008daa0027567))

## [5.0.1](https://github.com/dunay2/dvt/compare/v5.0.0...v5.0.1) (2026-03-28)

### Bug Fixes

* **adapters:** Harden lineage stale-claim recovery and redaction coverage ([#647](https://github.com/dunay2/dvt/issues/647)) ([0323b54](https://github.com/dunay2/dvt/commit/0323b54af9ddc97900c236b71dffb3db486095a6))

## [5.0.0](https://github.com/dunay2/dvt/compare/v4.14.0...v5.0.0) (2026-03-28)

### âš  BREAKING CHANGES

* **engine:** Adapters must be wrapped with ValidatingAdapter for runtime validation boundary enforcement
* **contracts:** EngineRunRef.runId now REQUIRED (was optional)

### Features

* **adapter-temporal:** Complete T4-3 compiledCodeRef propagation ([#374](https://github.com/dunay2/dvt/issues/374)) ([7f04e42](https://github.com/dunay2/dvt/commit/7f04e427e3aec4c936adfcbea46c36d50ae433c8))
* **adapters:** Add G3/G4 planning docs and initial Postgres intent store ([#356](https://github.com/dunay2/dvt/issues/356)) ([b03ab10](https://github.com/dunay2/dvt/commit/b03ab10b8ee439f97af1e307e4d2e75f41b6d73a))
* **adapters:** Add lineage runtime and worker ([#476](https://github.com/dunay2/dvt/issues/476)) ([2c895bd](https://github.com/dunay2/dvt/commit/2c895bd171c6e73465fdc73787441cc6da84161d))
* **adapters:** Finalize outbox worker extraction and ownership hardening ([#449](https://github.com/dunay2/dvt/issues/449)) ([88c35aa](https://github.com/dunay2/dvt/commit/88c35aa929f5ce99f4ca294349e862696683d530))
* **adapters:** Implement G4 T4-4 traceability compiled-code lineage module ([#371](https://github.com/dunay2/dvt/issues/371)) ([9a55274](https://github.com/dunay2/dvt/commit/9a552745192c74861dbbbf4b15d03116096107a6))
* **adapters:** Implement PostgreSQL persistence and Issue [#6](https://github.com/dunay2/dvt/issues/6) docs ([#248](https://github.com/dunay2/dvt/issues/248)) ([1f0186b](https://github.com/dunay2/dvt/commit/1f0186b41374e67283160c3be6e40b2fd500b021))
* **adapters:** Pin archived terminal snapshots ([#525](https://github.com/dunay2/dvt/issues/525)) ([ef9efcf](https://github.com/dunay2/dvt/commit/ef9efcf30dd02bb3022ab9111dc5e174f1aaef6c))
* **adapters:** remove simulateError and harden intent identity ([#592](https://github.com/dunay2/dvt/issues/592)) ([ea6973d](https://github.com/dunay2/dvt/commit/ea6973d0a82c87a6e8318d1f8d18fccb604469b4))
* **adapters:** S06 + S01 â€” Migration version table and dead contract cleanup ([#538](https://github.com/dunay2/dvt/issues/538)) ([7c63073](https://github.com/dunay2/dvt/commit/7c63073e64163a9a1962d218c9c034664c5d9831))
* **adapters:** Temporal adapter implementation (core) ([cc5581b](https://github.com/dunay2/dvt/commit/cc5581bf6ad6da094101beb604e7e112a9455f6b))
* **adapters:** ValidatingAdapter MVP + tests (wrap startRun) ([4422014](https://github.com/dunay2/dvt/commit/4422014210f6a43bd5b147e6625d4b472a1496b6))
* Add G7 projector worker runtime ([#487](https://github.com/dunay2/dvt/issues/487)) ([8c6f31e](https://github.com/dunay2/dvt/commit/8c6f31e276dc08f242faa3193a158f9cd4863df0))
* **api:** Add backpressure resilience envelope ([#532](https://github.com/dunay2/dvt/issues/532)) ([f0b1577](https://github.com/dunay2/dvt/commit/f0b157705450f9cb7593edc86314da6774ed46be))
* **api:** Add explicit cancel route and shared command execution ([#640](https://github.com/dunay2/dvt/issues/640)) ([f782bd4](https://github.com/dunay2/dvt/commit/f782bd4af27591fe35aa3d222c87223f31d7c731))
* **api:** Add planner-backed stored plan start flow ([#533](https://github.com/dunay2/dvt/issues/533)) ([f960284](https://github.com/dunay2/dvt/commit/f9602845365aa0e33012bfecdfcf15b7fb12b825))
* **api:** Add raw SQL admission snapshot source ([#524](https://github.com/dunay2/dvt/issues/524)) ([6190a41](https://github.com/dunay2/dvt/commit/6190a415dacf462e7742832d8945fdedd7fe6a30))
* **api:** Add reconciler health visibility ([#564](https://github.com/dunay2/dvt/issues/564)) ([4a96f94](https://github.com/dunay2/dvt/commit/4a96f94c8e1b4bc50b180e76ce05586cd81afb56))
* **api:** Add runtime query routes and execution guards ([#517](https://github.com/dunay2/dvt/issues/517)) ([699ca7c](https://github.com/dunay2/dvt/commit/699ca7cbdfbb23d89b71373d134a9fa51bcbdb55))
* **api:** Add startRun admission foundation ([#522](https://github.com/dunay2/dvt/issues/522)) ([1c52118](https://github.com/dunay2/dvt/commit/1c52118ae16e42211650023367e6e4c0f00853cd))
* **api:** Admission control operability â€” decision telemetry and capacity gauges ([#628](https://github.com/dunay2/dvt/issues/628)) ([af10c43](https://github.com/dunay2/dvt/commit/af10c43f50b818cd4913cf2f9397167d69128a86))
* **api:** Harden start-run parser edges ([#570](https://github.com/dunay2/dvt/issues/570)) ([7b917fb](https://github.com/dunay2/dvt/commit/7b917fba4141e029fe516c37d810ed35028f7bd8))
* **ci:** Add modular ARC policy traceability (ADR-0000c) ([#368](https://github.com/dunay2/dvt/issues/368)) ([35b3596](https://github.com/dunay2/dvt/commit/35b35967b66a51b9d049585b633b1c8f5344eeb9))
* Close temporal operational observability gaps ([#400](https://github.com/dunay2/dvt/issues/400)) ([d358fd4](https://github.com/dunay2/dvt/commit/d358fd4ccdc39f1417e8e143f33fa8e0e1002742))
* **contracts:** add CanvasState v1 schema for issue [#220](https://github.com/dunay2/dvt/issues/220) ([#247](https://github.com/dunay2/dvt/issues/247)) ([79ddab1](https://github.com/dunay2/dvt/commit/79ddab1fd40829b54021aa9ef5f2ca4b35fad864))
* **contracts:** Add glossary usage validator (issue [#226](https://github.com/dunay2/dvt/issues/226)) ([#255](https://github.com/dunay2/dvt/issues/255)) ([1133257](https://github.com/dunay2/dvt/commit/1133257b8a3e0f8ee62a719b661a5e9da00c1bb2))
* **contracts:** add ProvenanceEvent v1 schema for issue [#221](https://github.com/dunay2/dvt/issues/221) ([#249](https://github.com/dunay2/dvt/issues/249)) ([6a0a9b1](https://github.com/dunay2/dvt/commit/6a0a9b1797e396d0ee1b4cec0565b1d16e4caec0))
* **contracts:** Add reference validation script (issue [#228](https://github.com/dunay2/dvt/issues/228)) ([#253](https://github.com/dunay2/dvt/issues/253)) ([785a4e4](https://github.com/dunay2/dvt/commit/785a4e433d2415859fd05dfb265183808fedc763))
* **contracts:** Add RFC2119 validator in warning mode (issue [#229](https://github.com/dunay2/dvt/issues/229)) ([#252](https://github.com/dunay2/dvt/issues/252)) ([0691798](https://github.com/dunay2/dvt/commit/069179883f3487a359ffc11e2d0bd13e94d3f17b))
* **contracts:** Add runtime validation at API boundaries using Zod ([#196](https://github.com/dunay2/dvt/issues/196)) ([f08acf6](https://github.com/dunay2/dvt/commit/f08acf639660ecc71c0d8a5075750353e829a97f))
* **contracts:** Artifact store port and typed compiled code refs ([#384](https://github.com/dunay2/dvt/issues/384)) ([2687b47](https://github.com/dunay2/dvt/commit/2687b47cd9a5575edb3d0bb0404b4c07f7f11f3b))
* **contracts:** Complete Issue [#2](https://github.com/dunay2/dvt/issues/2) contract alignment ([#65](https://github.com/dunay2/dvt/issues/65)) ([e6eb2a0](https://github.com/dunay2/dvt/commit/e6eb2a0ea8b528db0d8aa707b2177c537d69a0b6))
* **contracts:** Complete planner Stage 1.1 boundary canonization ([#511](https://github.com/dunay2/dvt/issues/511)) ([e3c8e24](https://github.com/dunay2/dvt/commit/e3c8e243ff9f0c3b1268e7de38c8f41bec89a5aa))
* **contracts:** Govern execution plan versioning ([#518](https://github.com/dunay2/dvt/issues/518)) ([90f445c](https://github.com/dunay2/dvt/commit/90f445c45f52c712e2e9fe8715ff4df4a8424889))
* **contracts:** Promote core exports and authorization error ([a756222](https://github.com/dunay2/dvt/commit/a756222ba185b60ef02aa834ca914a032e809b43))
* **contracts:** reapply PR [#234](https://github.com/dunay2/dvt/issues/234) changes on top of main ([#236](https://github.com/dunay2/dvt/issues/236)) ([8486f36](https://github.com/dunay2/dvt/commit/8486f36f9eade484cf38584ebcebf6ed72bd797b))
* **contracts:** Validate executable TypeScript examples ([#251](https://github.com/dunay2/dvt/issues/251)) ([62f1eb1](https://github.com/dunay2/dvt/commit/62f1eb1ecbc77c0fb96c9f795ec99dc93c0dcc23))
* **ddd-cqrs:** DDD/CQRS package skeletons and docs updates ([#284](https://github.com/dunay2/dvt/issues/284)) ([5229c04](https://github.com/dunay2/dvt/commit/5229c043c4689adfd3070ff383d762eb97caf3a3))
* **docs,adapters:** Consolidate remaining value slices ([#590](https://github.com/dunay2/dvt/issues/590)) ([ea7bbc0](https://github.com/dunay2/dvt/commit/ea7bbc0bf5b9a614c63f85b1ecc26ae7687f1263))
* **docs:** Normalize Decision node properties in English ([#215](https://github.com/dunay2/dvt/issues/215)) ([6d65f82](https://github.com/dunay2/dvt/commit/6d65f8239df82050d207f9fafad642210c48774c))
* **engine:** Activate workflows with v2 run events and transactional bootstrap ([#274](https://github.com/dunay2/dvt/issues/274)) ([c914d55](https://github.com/dunay2/dvt/commit/c914d55c0c83518799c5e8a7de0c97e9376aa97a))
* **engine:** Add ADR-0030 reconciliation follow-ups without regressions ([#346](https://github.com/dunay2/dvt/issues/346)) ([6c85a2e](https://github.com/dunay2/dvt/commit/6c85a2e9ac4b370c16afb31f220005f247756d7f))
* **engine:** Add provider selection and authorization error support ([38a2df2](https://github.com/dunay2/dvt/commit/38a2df255bd454ed03fbc354d1a4a99b725a42ee))
* **engine:** Enforce determinism linting for Temporal workflows ([#195](https://github.com/dunay2/dvt/issues/195)) ([f086ab0](https://github.com/dunay2/dvt/commit/f086ab02d771d5c7e58f68cba3a0869c69f79e80)), closes [#4](https://github.com/dunay2/dvt/issues/4)
* **engine:** Formalize snapshot recovery and startup hardening ([#459](https://github.com/dunay2/dvt/issues/459)) ([4a88b41](https://github.com/dunay2/dvt/commit/4a88b4155e0f789e0084c872330cba55f551b381))
* **engine:** Migrate observability and intent lifecycle to current main baseline ([#333](https://github.com/dunay2/dvt/issues/333)) ([875a806](https://github.com/dunay2/dvt/commit/875a806cd003a5fe5f9522cd71c97f341fa184c9))
* **engine:** Migrate observability and intent lifecycle to current main baseline ([#335](https://github.com/dunay2/dvt/issues/335)) ([40f031c](https://github.com/dunay2/dvt/commit/40f031ce4ad0bfbcb01ef81314b7cb14e4b6d312))
* **engine:** Promote dependsOn to shared execution plan contract ([#241](https://github.com/dunay2/dvt/issues/241)) ([7d259ae](https://github.com/dunay2/dvt/commit/7d259ae0494c2d23ac3d0f3d1fa1db1d0fc745f3))
* **engine:** robust runtime validation adapter with strict error mapping ([5b11d30](https://github.com/dunay2/dvt/commit/5b11d3069fafd8c51720d609bf7dfd450185a316))
* **g5:** Harden standalone outbox worker service ([#421](https://github.com/dunay2/dvt/issues/421)) ([edd4c92](https://github.com/dunay2/dvt/commit/edd4c92e03b6087dbea57f8f55b725169338d7c0))
* implement outbox delivery worker for at-least-once event delivery ([5530358](https://github.com/dunay2/dvt/commit/55303586e5b768164456100fe61a1ba115f0127f))
* implement outbox delivery worker with comprehensive tests ([45a7f78](https://github.com/dunay2/dvt/commit/45a7f78b5592c0aae5269648e80aa63c79d21975))
* implement TypeScript types for engine contracts ([aa93cf3](https://github.com/dunay2/dvt/commit/aa93cf333f6cf060ed318a94d009b15ac8700d5b))
* implement TypeScript types for engine contracts ([090be4e](https://github.com/dunay2/dvt/commit/090be4e9cd97f50b76827f09db71ba58c3534ae0))
* Phase 2 - Projector and Engine adapter contracts ([#56](https://github.com/dunay2/dvt/issues/56)) ([81bfec8](https://github.com/dunay2/dvt/commit/81bfec85d59eb1b20be88fecd805dcbb75c44ebd))
* **planner:** Add compiledCodeRef enrichment pipeline (G4 T4.2) ([#362](https://github.com/dunay2/dvt/issues/362)) ([89ab09f](https://github.com/dunay2/dvt/commit/89ab09f6c8dac1a6a8eab7a8a6572dc8da9b65eb))
* Promote AuthorizationError and provider selection core exports ([39585cb](https://github.com/dunay2/dvt/commit/39585cbef4598e17e587a11b65b6adf60e394cc3))
* **state-store:** Add archive artifact helpers ([#523](https://github.com/dunay2/dvt/issues/523)) ([065ac4d](https://github.com/dunay2/dvt/commit/065ac4d090d71ba2e07b652a3a61b1d9b1254fff))
* **state-store:** Archive export, verifier, Postgres adapter, and test coverage ([#535](https://github.com/dunay2/dvt/issues/535)) ([bac3b4c](https://github.com/dunay2/dvt/commit/bac3b4c9bbc79c035284045b75f5ab782c8510cb))
* **state-store:** G5-PR2 â€” Deferred deletion and restore ([#536](https://github.com/dunay2/dvt/issues/536)) ([91fa3a0](https://github.com/dunay2/dvt/commit/91fa3a0eb21e41fe2f7d5691fde62e2490928f2c))
* **state-store:** G5-PR3 â€” Delivery buffer retention and purge ([#540](https://github.com/dunay2/dvt/issues/540)) ([709782b](https://github.com/dunay2/dvt/commit/709782bae3e8a4abba0e9666bad18ed82e6ea4ce))
* **state-store:** Implement issue [#6](https://github.com/dunay2/dvt/issues/6) postgres adapter foundation ([#202](https://github.com/dunay2/dvt/issues/202)) ([b112354](https://github.com/dunay2/dvt/commit/b1123545e9ef0e1e669d64519ea6a1c916553a6a))
* **state-store:** S12 â€” Remove deprecated write paths ([#597](https://github.com/dunay2/dvt/issues/597)) ([19181b6](https://github.com/dunay2/dvt/commit/19181b60027e51e9374a9e4f60461954592735a5))
* **temporal:** deterministic continue-as-new policy for [#15](https://github.com/dunay2/dvt/issues/15) (slice 3) ([#242](https://github.com/dunay2/dvt/issues/242)) ([084fe78](https://github.com/dunay2/dvt/commit/084fe78694ddac73c0e84ffb37993e114c1d22e9))
* **temporal:** deterministic DAG-layer scheduler slice for [#15](https://github.com/dunay2/dvt/issues/15) ([#240](https://github.com/dunay2/dvt/issues/240)) ([941670a](https://github.com/dunay2/dvt/commit/941670a944047ab9a29681b2cef433fa6c93d0d7))
* **temporal:** Preserve completed step results across continue-as-new ([#596](https://github.com/dunay2/dvt/issues/596)) ([dcd9a70](https://github.com/dunay2/dvt/commit/dcd9a70fe205c2b99996f2a95923d1c89b77b041))
* **traceability:** Govern OpenLineage facet contracts ([#415](https://github.com/dunay2/dvt/issues/415)) ([3e738e0](https://github.com/dunay2/dvt/commit/3e738e0d350b3b0318e299052824e15574930566))
* TypeScript project structure with adapter-agnostic contracts ([566f707](https://github.com/dunay2/dvt/commit/566f70746e52f2f485fa5a82966a007843da2eab)), closes [#2](https://github.com/dunay2/dvt/issues/2)
* TypeScript project structure with adapter-agnostic contracts ([#55](https://github.com/dunay2/dvt/issues/55)) ([566f707](https://github.com/dunay2/dvt/commit/566f70746e52f2f485fa5a82966a007843da2eab))
* U2 temporal lookup run ref ([#352](https://github.com/dunay2/dvt/issues/352)) ([ba0df13](https://github.com/dunay2/dvt/commit/ba0df13b5ae792177ce7417c66773ff998b0df97))

### Bug Fixes

* **adapter-postgres:** quote stale snapshot schema ([#468](https://github.com/dunay2/dvt/issues/468)) ([5d7c1d0](https://github.com/dunay2/dvt/commit/5d7c1d044d5f96c3c503e8414d08e46a1d4c0524))
* **adapters:** Corrige advertencias SonarQube y tipado ([#355](https://github.com/dunay2/dvt/issues/355)) ([d353e5a](https://github.com/dunay2/dvt/commit/d353e5a70242c641122638f1daa1542bc48b63fc))
* **adapters:** Harden archive SQL and validation ([#587](https://github.com/dunay2/dvt/issues/587)) ([b59c29c](https://github.com/dunay2/dvt/commit/b59c29cca737088977fa2b02f790988b31b67ffe))
* **adapters:** Harden outbox worker runtime lifecycle ([d2544c6](https://github.com/dunay2/dvt/commit/d2544c64484cf7c2012d154e5f2e54800cd6bd49))
* **adapters:** Harden outbox-worker cleanup error serialization ([#483](https://github.com/dunay2/dvt/issues/483)) ([d97f755](https://github.com/dunay2/dvt/commit/d97f755f08568fca0b469f9dcef0202b998d7a2a))
* **adapters:** Make outbox claim timeout configurable ([#568](https://github.com/dunay2/dvt/issues/568)) ([f1b3b31](https://github.com/dunay2/dvt/commit/f1b3b3163401f138a19b81d8a34a3be69822dba3))
* **adapters:** Normalize Temporal not-found detection robustness ([#572](https://github.com/dunay2/dvt/issues/572)) ([f848b4a](https://github.com/dunay2/dvt/commit/f848b4a0fa6c7f1c95f8b6897f77e2c17edc9a8a))
* **adapters:** Tighten claim timeout and docs guards ([#576](https://github.com/dunay2/dvt/issues/576)) ([30d3907](https://github.com/dunay2/dvt/commit/30d39078030718b7bab7c8cfd61fb2e52af1c558))
* add .eslintignore to exclude test files from type-aware linting ([33b3c23](https://github.com/dunay2/dvt/commit/33b3c232a6f9e1564eeccd445a191cfe5782c01c))
* address code review feedback ([9c81f2b](https://github.com/dunay2/dvt/commit/9c81f2b08f27569175c444c059bcf082d34a62fa))
* ADR-0031 tenant isolation for adapter-postgres ([#342](https://github.com/dunay2/dvt/issues/342)) ([45a40c1](https://github.com/dunay2/dvt/commit/45a40c17469a4e9067d0618287dc69519d6a5e7a))
* align spacing in .golden/README.md with main branch ([0e68a10](https://github.com/dunay2/dvt/commit/0e68a1047f298ad1f0014b17e2370f58c3202f6f))
* **api:** Build observability packages before API tests ([#351](https://github.com/dunay2/dvt/issues/351)) ([70793e1](https://github.com/dunay2/dvt/commit/70793e16f962a69e7a2542167e6fe8b326a1f813))
* **api:** Harden planner-backed startRun validation and evidence ([#541](https://github.com/dunay2/dvt/issues/541)) ([6ffc260](https://github.com/dunay2/dvt/commit/6ffc260e7e60f38ae373117f1efe85cd97f6b635))
* **api:** Harden RC-D1 health runtime watchdog and QA closure ([#555](https://github.com/dunay2/dvt/issues/555)) ([681c27c](https://github.com/dunay2/dvt/commit/681c27c0131d1ebccedf5ddceb35f9661125490c))
* **api:** Make fallback writes atomic ([#583](https://github.com/dunay2/dvt/issues/583)) ([5760fcf](https://github.com/dunay2/dvt/commit/5760fcf20fdfb0b352c40ebc32fdf97b7f721a64))
* **api:** Map missing startRun adapter to 422 ([#480](https://github.com/dunay2/dvt/issues/480)) ([470d994](https://github.com/dunay2/dvt/commit/470d99468d117f7b9de335325cd6eea3f3a09c11))
* **api:** split startRun route parser ([#580](https://github.com/dunay2/dvt/issues/580)) ([8abd9d6](https://github.com/dunay2/dvt/commit/8abd9d638896d5793ceaaf57d14bdb383a04794d))
* apply Prettier formatting to all files ([97b0e5d](https://github.com/dunay2/dvt/commit/97b0e5d56d51ed963005981bec51aacfb6cb9821))
* **ci:** Avoid incompatible Vitest ESLint plugin load ([21c5620](https://github.com/dunay2/dvt/commit/21c5620b239d298f4e8f1c21c20ebcbab228c39f))
* **ci:** Ensure contracts package is built before engine tests ([#273](https://github.com/dunay2/dvt/issues/273)) ([4851e1b](https://github.com/dunay2/dvt/commit/4851e1bf05a4e085b52e748f3abbe901ef4d0271))
* **ci:** Ensure contracts package is built before engine tests ([#281](https://github.com/dunay2/dvt/issues/281)) ([9cd8e70](https://github.com/dunay2/dvt/commit/9cd8e70b2a017e1fbc2166ba3e17d428d56c6a9e))
* **ci:** Harden workspace prebuild chains ([#485](https://github.com/dunay2/dvt/issues/485)) ([91fc13a](https://github.com/dunay2/dvt/commit/91fc13ac2793257d33bdca8574e556fdebb1bbc0))
* **ci:** Lock platform baseline ([#499](https://github.com/dunay2/dvt/issues/499)) ([fd8261a](https://github.com/dunay2/dvt/commit/fd8261ab78d84d2b5dda5a3db242dd0e78e1d05b))
* **ci:** Restore @dvt/crypto resolution and normalize run context ([#337](https://github.com/dunay2/dvt/issues/337)) ([9435259](https://github.com/dunay2/dvt/commit/943525933e2ae28137d1bfc4787041cd0bda66dd))
* **ci:** Stabilize main quality checks after docs merge ([#349](https://github.com/dunay2/dvt/issues/349)) ([cb7a734](https://github.com/dunay2/dvt/commit/cb7a7348605ef53de10e781de374e73823bc86d0))
* **ci:** Use github.rest.pulls.listFiles in PR Quality Gate detect_changes step ([0676d0b](https://github.com/dunay2/dvt/commit/0676d0bc2b10d7a7b0277343480fe126e4823577))
* **ci:** Workflow correctness and efficiency improvements ([#612](https://github.com/dunay2/dvt/issues/612)) ([e2f3b7b](https://github.com/dunay2/dvt/commit/e2f3b7b607249abbc124c1be0d3094fe672e5a66))
* **contracts:** Add workflows/errors and exports ([90717b0](https://github.com/dunay2/dvt/commit/90717b0c201a8a70e6d506986a000273928b5a22))
* **contracts:** Align golden hash generator with baseline contract ([#350](https://github.com/dunay2/dvt/issues/350)) ([7a2e226](https://github.com/dunay2/dvt/commit/7a2e226104bfda2fd804b7fb893f985eb839106f))
* **contracts:** Default message param in ValidationException.fromZodError ([6891a97](https://github.com/dunay2/dvt/commit/6891a9750a943e65c3289c557c0e30e1482a67c5))
* **contracts:** Harden planner boundary validation ([#530](https://github.com/dunay2/dvt/issues/530)) ([a6f8e22](https://github.com/dunay2/dvt/commit/a6f8e2240f6a104e501e8990adddf9f819f0be8c))
* **contracts:** Wire runtime boundary validation in active engine entry points ([#204](https://github.com/dunay2/dvt/issues/204)) ([e47e4f0](https://github.com/dunay2/dvt/commit/e47e4f00481fef2d4949af7b13db48850f61f007))
* **deps:** Align adapter dependency graphs ([#503](https://github.com/dunay2/dvt/issues/503)) ([1775dfb](https://github.com/dunay2/dvt/commit/1775dfbb02762e08a51ab880d2d12f0930c9952f))
* **deps:** Make tslib explicit runtime helper ([#500](https://github.com/dunay2/dvt/issues/500)) ([a7e202a](https://github.com/dunay2/dvt/commit/a7e202a2ce193d9988876d383e6a43c6a49a3f5e))
* **docs:** avoid broken-link false positive in CONTRACT_TEMPLATE.v1.md (issue [#224](https://github.com/dunay2/dvt/issues/224)) ([#246](https://github.com/dunay2/dvt/issues/246)) ([fb11ffc](https://github.com/dunay2/dvt/commit/fb11ffc4cac9e73d087c07248d6b6d7bbdb6dcdb))
* **docs:** Extract normative security invariants from THREAT_MODEL [#63](https://github.com/dunay2/dvt/issues/63) ([#64](https://github.com/dunay2/dvt/issues/64)) ([dae7055](https://github.com/dunay2/dvt/commit/dae7055b9435225a592e130f10837528d46cbf9a))
* **docs:** Restore RC-F1 note and PR [#605](https://github.com/dunay2/dvt/issues/605) link lost in cherry-pick ([#608](https://github.com/dunay2/dvt/issues/608)) ([0585bb6](https://github.com/dunay2/dvt/commit/0585bb6979eec822fee00d4ef398d284a0e31b4e))
* **engine:** Add resilience hardening for WorkflowEngine ([#206](https://github.com/dunay2/dvt/issues/206)) ([ec0261a](https://github.com/dunay2/dvt/commit/ec0261af4b96a283b0bc9c3d396b88862231f73d))
* **engine:** Add timeouts and reduce signal complexity on runtime boundaries ([#205](https://github.com/dunay2/dvt/issues/205)) ([6b3493d](https://github.com/dunay2/dvt/commit/6b3493dd7afab6f951b1c00cbd946ed849b9f740))
* **engine:** Emit markResolved warning when metric sink fails ([#553](https://github.com/dunay2/dvt/issues/553)) ([e509b46](https://github.com/dunay2/dvt/commit/e509b462be27c2ecfc58ad4eecadadca55db2939))
* **engine:** Enforce ESLint import order and type grouping in validatingAdapter.test.ts ([c7ce279](https://github.com/dunay2/dvt/commit/c7ce279a7d58633da1a6d2dd929f97cded61ebc0))
* **engine:** Harden bootstrap ordering and projector transitions ([#452](https://github.com/dunay2/dvt/issues/452)) ([4a5d104](https://github.com/dunay2/dvt/commit/4a5d1042c6ba2698f7aced053f5a339ffb514f1e))
* **engine:** Harden G3 reconciler bootstrap and stabilize CI ([#360](https://github.com/dunay2/dvt/issues/360)) ([d7f07a5](https://github.com/dunay2/dvt/commit/d7f07a5d5f470fca437c2f9871e0c22f8922dbf5))
* **engine:** Harden markResolved observability and close RC-A5 QA findings ([#549](https://github.com/dunay2/dvt/issues/549)) ([28d8922](https://github.com/dunay2/dvt/commit/28d8922efe2edf114ad4f41cf428c4d82fc92309))
* **engine:** Harden outbox ordering and correctness ([#444](https://github.com/dunay2/dvt/issues/444)) ([8b79a98](https://github.com/dunay2/dvt/commit/8b79a980775329a3f070dda485b30496981fa7f3))
* **engine:** Harden RC-A5 markResolved observability failure handling ([#554](https://github.com/dunay2/dvt/issues/554)) ([5d891c5](https://github.com/dunay2/dvt/commit/5d891c5796abea6eeada942a4c7a1c60477ef895))
* **engine:** Inline AuthorizationError to avoid contracts entry resolution ([8c00a4d](https://github.com/dunay2/dvt/commit/8c00a4db8eed4f4973821f1f708757fce7ac475d))
* **engine:** Reconcile provider run id after pre-bootstrap start ([#497](https://github.com/dunay2/dvt/issues/497)) ([e356625](https://github.com/dunay2/dvt/commit/e356625c3010d1b1037233d71391204262442c4f))
* **engine:** Remove process.env defaults from provider selection ([#197](https://github.com/dunay2/dvt/issues/197)) ([c5d521a](https://github.com/dunay2/dvt/commit/c5d521a75a937bccd5eadfaa302107000b8ec8c5))
* **engine:** Robust default provider selection and reduce complexity ([#200](https://github.com/dunay2/dvt/issues/200)) ([4ddf2cc](https://github.com/dunay2/dvt/commit/4ddf2ccb5f1005ffdf8133b19f2ed7a8a0edcf16))
* **outbox:** accurate metrics + ordering ([412dbc3](https://github.com/dunay2/dvt/commit/412dbc39647eb2002438325e67a465f50c450350))
* Resolve engine contracts path mapping to dist declarations ([#116](https://github.com/dunay2/dvt/issues/116)) ([ca59788](https://github.com/dunay2/dvt/commit/ca597886f1ed10246c0608075baeb8f1fe36fa2e))
* resolve merge conflict in .golden/README.md ([db41a99](https://github.com/dunay2/dvt/commit/db41a990bc173c8ed57be095300fb81ee1619bc4))
* Stabilize auth runtime and planner changes ([#396](https://github.com/dunay2/dvt/issues/396)) ([2a39101](https://github.com/dunay2/dvt/commit/2a39101bc5d1abf9921c3e46f300d39cdbdba039))
* **state-store:** Add migration 002 for claimed_at/index parity (2026-02-19 22:49 UTC) ([#259](https://github.com/dunay2/dvt/issues/259)) ([52f6b3b](https://github.com/dunay2/dvt/commit/52f6b3b814c91e0112261772009cdac1d87c0e8c))
* **state-store:** Build dependency graph before tests ([#618](https://github.com/dunay2/dvt/issues/618)) ([04e3796](https://github.com/dunay2/dvt/commit/04e3796bcf39607289dc15d8249dbc8e5d88045d))
* **state-store:** Harden archive lifecycle helper validation ([#521](https://github.com/dunay2/dvt/issues/521)) ([1d5fa74](https://github.com/dunay2/dvt/commit/1d5fa746bf04f2585e1a6317273661c77e69060e))
* **state-store:** Harden intent store conflict semantics ([#475](https://github.com/dunay2/dvt/issues/475)) ([a2f2883](https://github.com/dunay2/dvt/commit/a2f2883b0c7528620b0871262c837b184c1be5b7))
* **state-store:** Preserve migration timeout semantics ([#473](https://github.com/dunay2/dvt/issues/473)) ([88d0190](https://github.com/dunay2/dvt/commit/88d01901b2a8363c3813e43cc6e457e690bc4b7f))
* **temporal:** Align logical and engine attempt semantics ([#238](https://github.com/dunay2/dvt/issues/238)) ([65d5950](https://github.com/dunay2/dvt/commit/65d59508388aed43e8e40eba085fb06acfca6440))
* **temporal:** Require explicit env injection for config loader ([#198](https://github.com/dunay2/dvt/issues/198)) ([567a835](https://github.com/dunay2/dvt/commit/567a835568c3866557f3d765a1f536ed7d5185bc))
* **temporal:** Run existing tests for integration job ([2e16418](https://github.com/dunay2/dvt/commit/2e1641800b0633c689533d20f46df48789db937f))
* update pnpm version to 9 in all workflow files ([04de73b](https://github.com/dunay2/dvt/commit/04de73bf3ac4b4571c14ae9916080b58845709eb))
* use relative paths in JSDoc references ([e5c2996](https://github.com/dunay2/dvt/commit/e5c29960d05716ce5261782122d8e3ecc00d3118))
* **validation:** make formatZodPath robust for PropertyKey[] paths ([54bfeda](https://github.com/dunay2/dvt/commit/54bfeda334cc1f1f2f0250d1acc47ffbc11938d2))
* Wire reconciler watchdog health degradation ([#611](https://github.com/dunay2/dvt/issues/611)) ([3d11bf0](https://github.com/dunay2/dvt/commit/3d11bf0893c289668636c2fa70a065866c7cd802))

## [4.14.0](https://github.com/dunay2/dvt/compare/v4.13.0...v4.14.0) (2026-03-28)

### Features

* **api:** Add explicit cancel route and shared command execution ([#640](https://github.com/dunay2/dvt/issues/640)) ([f782bd4](https://github.com/dunay2/dvt/commit/f782bd4af27591fe35aa3d222c87223f31d7c731))

## [4.13.0](https://github.com/dunay2/dvt/compare/v4.12.3...v4.13.0) (2026-03-27)

### Features

* **api:** Admission control operability â€” decision telemetry and capacity gauges ([#628](https://github.com/dunay2/dvt/issues/628)) ([af10c43](https://github.com/dunay2/dvt/commit/af10c43f50b818cd4913cf2f9397167d69128a86))

## [4.12.3](https://github.com/dunay2/dvt/compare/v4.12.2...v4.12.3) (2026-03-25)

### Bug Fixes

* **state-store:** Build dependency graph before tests ([#618](https://github.com/dunay2/dvt/issues/618)) ([04e3796](https://github.com/dunay2/dvt/commit/04e3796bcf39607289dc15d8249dbc8e5d88045d))

## [4.12.2](https://github.com/dunay2/dvt/compare/v4.12.1...v4.12.2) (2026-03-25)

### Bug Fixes

* **ci:** Workflow correctness and efficiency improvements ([#612](https://github.com/dunay2/dvt/issues/612)) ([e2f3b7b](https://github.com/dunay2/dvt/commit/e2f3b7b607249abbc124c1be0d3094fe672e5a66))
* Wire reconciler watchdog health degradation ([#611](https://github.com/dunay2/dvt/issues/611)) ([3d11bf0](https://github.com/dunay2/dvt/commit/3d11bf0893c289668636c2fa70a065866c7cd802))

## [4.12.1](https://github.com/dunay2/dvt/compare/v4.12.0...v4.12.1) (2026-03-25)

### Bug Fixes

* **docs:** Restore RC-F1 note and PR [#605](https://github.com/dunay2/dvt/issues/605) link lost in cherry-pick ([#608](https://github.com/dunay2/dvt/issues/608)) ([0585bb6](https://github.com/dunay2/dvt/commit/0585bb6979eec822fee00d4ef398d284a0e31b4e))

## [4.12.0](https://github.com/dunay2/dvt/compare/v4.11.0...v4.12.0) (2026-03-24)

### Features

* **state-store:** S12 â€” Remove deprecated write paths ([#597](https://github.com/dunay2/dvt/issues/597)) ([19181b6](https://github.com/dunay2/dvt/commit/19181b60027e51e9374a9e4f60461954592735a5))

## [4.11.0](https://github.com/dunay2/dvt/compare/v4.10.0...v4.11.0) (2026-03-24)

### Features

* **adapters:** remove simulateError and harden intent identity ([#592](https://github.com/dunay2/dvt/issues/592)) ([ea6973d](https://github.com/dunay2/dvt/commit/ea6973d0a82c87a6e8318d1f8d18fccb604469b4))
* **temporal:** Preserve completed step results across continue-as-new ([#596](https://github.com/dunay2/dvt/issues/596)) ([dcd9a70](https://github.com/dunay2/dvt/commit/dcd9a70fe205c2b99996f2a95923d1c89b77b041))

## [4.10.0](https://github.com/dunay2/dvt/compare/v4.9.3...v4.10.0) (2026-03-24)

### Features

* **docs,adapters:** Consolidate remaining value slices ([#590](https://github.com/dunay2/dvt/issues/590)) ([ea7bbc0](https://github.com/dunay2/dvt/commit/ea7bbc0bf5b9a614c63f85b1ecc26ae7687f1263))

### Bug Fixes

* **adapters:** Harden archive SQL and validation ([#587](https://github.com/dunay2/dvt/issues/587)) ([b59c29c](https://github.com/dunay2/dvt/commit/b59c29cca737088977fa2b02f790988b31b67ffe))

## [4.9.3](https://github.com/dunay2/dvt/compare/v4.9.2...v4.9.3) (2026-03-23)

### Bug Fixes

* **api:** Make fallback writes atomic ([#583](https://github.com/dunay2/dvt/issues/583)) ([5760fcf](https://github.com/dunay2/dvt/commit/5760fcf20fdfb0b352c40ebc32fdf97b7f721a64))
* **api:** split startRun route parser ([#580](https://github.com/dunay2/dvt/issues/580)) ([8abd9d6](https://github.com/dunay2/dvt/commit/8abd9d638896d5793ceaaf57d14bdb383a04794d))

## [4.9.2](https://github.com/dunay2/dvt/compare/v4.9.1...v4.9.2) (2026-03-23)

### Bug Fixes

* **adapters:** Tighten claim timeout and docs guards ([#576](https://github.com/dunay2/dvt/issues/576)) ([30d3907](https://github.com/dunay2/dvt/commit/30d39078030718b7bab7c8cfd61fb2e52af1c558))

## [4.9.1](https://github.com/dunay2/dvt/compare/v4.9.0...v4.9.1) (2026-03-23)

### Bug Fixes

* **adapters:** Normalize Temporal not-found detection robustness ([#572](https://github.com/dunay2/dvt/issues/572)) ([f848b4a](https://github.com/dunay2/dvt/commit/f848b4a0fa6c7f1c95f8b6897f77e2c17edc9a8a))

## [4.9.0](https://github.com/dunay2/dvt/compare/v4.8.1...v4.9.0) (2026-03-23)

### Features

* **api:** Harden start-run parser edges ([#570](https://github.com/dunay2/dvt/issues/570)) ([7b917fb](https://github.com/dunay2/dvt/commit/7b917fba4141e029fe516c37d810ed35028f7bd8))

## [4.8.1](https://github.com/dunay2/dvt/compare/v4.8.0...v4.8.1) (2026-03-23)

### Bug Fixes

* **adapters:** Make outbox claim timeout configurable ([#568](https://github.com/dunay2/dvt/issues/568)) ([f1b3b31](https://github.com/dunay2/dvt/commit/f1b3b3163401f138a19b81d8a34a3be69822dba3))

## [4.8.0](https://github.com/dunay2/dvt/compare/v4.7.2...v4.8.0) (2026-03-23)

### Features

* **api:** Add reconciler health visibility ([#564](https://github.com/dunay2/dvt/issues/564)) ([4a96f94](https://github.com/dunay2/dvt/commit/4a96f94c8e1b4bc50b180e76ce05586cd81afb56))

## [4.7.2](https://github.com/dunay2/dvt/compare/v4.7.1...v4.7.2) (2026-03-23)

### Bug Fixes

* **api:** Harden RC-D1 health runtime watchdog and QA closure ([#555](https://github.com/dunay2/dvt/issues/555)) ([681c27c](https://github.com/dunay2/dvt/commit/681c27c0131d1ebccedf5ddceb35f9661125490c))
* **engine:** Harden RC-A5 markResolved observability failure handling ([#554](https://github.com/dunay2/dvt/issues/554)) ([5d891c5](https://github.com/dunay2/dvt/commit/5d891c5796abea6eeada942a4c7a1c60477ef895))

## [4.7.1](https://github.com/dunay2/dvt/compare/v4.7.0...v4.7.1) (2026-03-22)

### Bug Fixes

* **engine:** Emit markResolved warning when metric sink fails ([#553](https://github.com/dunay2/dvt/issues/553)) ([e509b46](https://github.com/dunay2/dvt/commit/e509b462be27c2ecfc58ad4eecadadca55db2939))
* **engine:** Harden markResolved observability and close RC-A5 QA findings ([#549](https://github.com/dunay2/dvt/issues/549)) ([28d8922](https://github.com/dunay2/dvt/commit/28d8922efe2edf114ad4f41cf428c4d82fc92309))

## [4.7.0](https://github.com/dunay2/dvt/compare/v4.6.0...v4.7.0) (2026-03-21)

### Features

* **adapters:** S06 + S01 â€” Migration version table and dead contract cleanup ([#538](https://github.com/dunay2/dvt/issues/538)) ([7c63073](https://github.com/dunay2/dvt/commit/7c63073e64163a9a1962d218c9c034664c5d9831))
* **state-store:** G5-PR3 â€” Delivery buffer retention and purge ([#540](https://github.com/dunay2/dvt/issues/540)) ([709782b](https://github.com/dunay2/dvt/commit/709782bae3e8a4abba0e9666bad18ed82e6ea4ce))

## [4.6.0](https://github.com/dunay2/dvt/compare/v4.5.0...v4.6.0) (2026-03-21)

### Features

* **state-store:** Archive export, verifier, Postgres adapter, and test coverage ([#535](https://github.com/dunay2/dvt/issues/535)) ([bac3b4c](https://github.com/dunay2/dvt/commit/bac3b4c9bbc79c035284045b75f5ab782c8510cb))
* **state-store:** G5-PR2 â€” Deferred deletion and restore ([#536](https://github.com/dunay2/dvt/issues/536)) ([91fa3a0](https://github.com/dunay2/dvt/commit/91fa3a0eb21e41fe2f7d5691fde62e2490928f2c))

### Bug Fixes

* **api:** Harden planner-backed startRun validation and evidence ([#541](https://github.com/dunay2/dvt/issues/541)) ([6ffc260](https://github.com/dunay2/dvt/commit/6ffc260e7e60f38ae373117f1efe85cd97f6b635))

## [4.5.0](https://github.com/dunay2/dvt/compare/v4.4.0...v4.5.0) (2026-03-21)

### Features

* **api:** Add planner-backed stored plan start flow ([#533](https://github.com/dunay2/dvt/issues/533)) ([f960284](https://github.com/dunay2/dvt/commit/f9602845365aa0e33012bfecdfcf15b7fb12b825))

## [4.4.0](https://github.com/dunay2/dvt/compare/v4.3.0...v4.4.0) (2026-03-21)

### Features

* **api:** Add backpressure resilience envelope ([#532](https://github.com/dunay2/dvt/issues/532)) ([f0b1577](https://github.com/dunay2/dvt/commit/f0b157705450f9cb7593edc86314da6774ed46be))

### Bug Fixes

* **contracts:** Harden planner boundary validation ([#530](https://github.com/dunay2/dvt/issues/530)) ([a6f8e22](https://github.com/dunay2/dvt/commit/a6f8e2240f6a104e501e8990adddf9f819f0be8c))

## [4.3.0](https://github.com/dunay2/dvt/compare/v4.2.2...v4.3.0) (2026-03-20)

### Features

* **adapters:** Pin archived terminal snapshots ([#525](https://github.com/dunay2/dvt/issues/525)) ([ef9efcf](https://github.com/dunay2/dvt/commit/ef9efcf30dd02bb3022ab9111dc5e174f1aaef6c))
* **api:** Add raw SQL admission snapshot source ([#524](https://github.com/dunay2/dvt/issues/524)) ([6190a41](https://github.com/dunay2/dvt/commit/6190a415dacf462e7742832d8945fdedd7fe6a30))
* **api:** Add runtime query routes and execution guards ([#517](https://github.com/dunay2/dvt/issues/517)) ([699ca7c](https://github.com/dunay2/dvt/commit/699ca7cbdfbb23d89b71373d134a9fa51bcbdb55))
* **api:** Add startRun admission foundation ([#522](https://github.com/dunay2/dvt/issues/522)) ([1c52118](https://github.com/dunay2/dvt/commit/1c52118ae16e42211650023367e6e4c0f00853cd))
* **contracts:** Complete planner Stage 1.1 boundary canonization ([#511](https://github.com/dunay2/dvt/issues/511)) ([e3c8e24](https://github.com/dunay2/dvt/commit/e3c8e243ff9f0c3b1268e7de38c8f41bec89a5aa))
* **contracts:** Govern execution plan versioning ([#518](https://github.com/dunay2/dvt/issues/518)) ([90f445c](https://github.com/dunay2/dvt/commit/90f445c45f52c712e2e9fe8715ff4df4a8424889))
* **state-store:** Add archive artifact helpers ([#523](https://github.com/dunay2/dvt/issues/523)) ([065ac4d](https://github.com/dunay2/dvt/commit/065ac4d090d71ba2e07b652a3a61b1d9b1254fff))

### Bug Fixes

* **state-store:** Harden archive lifecycle helper validation ([#521](https://github.com/dunay2/dvt/issues/521)) ([1d5fa74](https://github.com/dunay2/dvt/commit/1d5fa746bf04f2585e1a6317273661c77e69060e))

## [4.2.2](https://github.com/dunay2/dvt/compare/v4.2.1...v4.2.2) (2026-03-17)

### Bug Fixes

* **deps:** Make tslib explicit runtime helper ([#500](https://github.com/dunay2/dvt/issues/500)) ([a7e202a](https://github.com/dunay2/dvt/commit/a7e202a2ce193d9988876d383e6a43c6a49a3f5e))

## [4.2.1](https://github.com/dunay2/dvt/compare/v4.2.0...v4.2.1) (2026-03-16)

### Bug Fixes

* **ci:** Lock platform baseline ([#499](https://github.com/dunay2/dvt/issues/499)) ([fd8261a](https://github.com/dunay2/dvt/commit/fd8261ab78d84d2b5dda5a3db242dd0e78e1d05b))
* **engine:** Reconcile provider run id after pre-bootstrap start ([#497](https://github.com/dunay2/dvt/issues/497)) ([e356625](https://github.com/dunay2/dvt/commit/e356625c3010d1b1037233d71391204262442c4f))

## [4.2.0](https://github.com/dunay2/dvt/compare/v4.1.2...v4.2.0) (2026-03-16)

### Features

* Add G7 projector worker runtime ([#487](https://github.com/dunay2/dvt/issues/487)) ([8c6f31e](https://github.com/dunay2/dvt/commit/8c6f31e276dc08f242faa3193a158f9cd4863df0))

## [4.1.2](https://github.com/dunay2/dvt/compare/v4.1.1...v4.1.2) (2026-03-16)

### Bug Fixes

* **adapters:** Harden outbox-worker cleanup error serialization ([#483](https://github.com/dunay2/dvt/issues/483)) ([d97f755](https://github.com/dunay2/dvt/commit/d97f755f08568fca0b469f9dcef0202b998d7a2a))
* **ci:** Harden workspace prebuild chains ([#485](https://github.com/dunay2/dvt/issues/485)) ([91fc13a](https://github.com/dunay2/dvt/commit/91fc13ac2793257d33bdca8574e556fdebb1bbc0))

## [4.1.1](https://github.com/dunay2/dvt/compare/v4.1.0...v4.1.1) (2026-03-16)

### Bug Fixes

* **api:** Map missing startRun adapter to 422 ([#480](https://github.com/dunay2/dvt/issues/480)) ([470d994](https://github.com/dunay2/dvt/commit/470d99468d117f7b9de335325cd6eea3f3a09c11))

## [4.1.0](https://github.com/dunay2/dvt/compare/v4.0.1...v4.1.0) (2026-03-15)

### Features

* **adapters:** Add lineage runtime and worker ([#476](https://github.com/dunay2/dvt/issues/476)) ([2c895bd](https://github.com/dunay2/dvt/commit/2c895bd171c6e73465fdc73787441cc6da84161d))

## [4.0.1](https://github.com/dunay2/dvt/compare/v4.0.0...v4.0.1) (2026-03-15)

### Bug Fixes

* **state-store:** Harden intent store conflict semantics ([#475](https://github.com/dunay2/dvt/issues/475)) ([a2f2883](https://github.com/dunay2/dvt/commit/a2f2883b0c7528620b0871262c837b184c1be5b7))

## [4.0.0](https://github.com/dunay2/dvt/compare/v3.5.1...v4.0.0) (2026-03-15)

### âš  BREAKING CHANGES

* **engine:** Adapters must be wrapped with ValidatingAdapter for runtime validation boundary enforcement
* **contracts:** EngineRunRef.runId now REQUIRED (was optional)
* **ci:** None (new tooling only, no semantic changes)

### Features

* **adapter-temporal:** Complete T4-3 compiledCodeRef propagation ([#374](https://github.com/dunay2/dvt/issues/374)) ([7f04e42](https://github.com/dunay2/dvt/commit/7f04e427e3aec4c936adfcbea46c36d50ae433c8))
* **adapters:** Add G3/G4 planning docs and initial Postgres intent store ([#356](https://github.com/dunay2/dvt/issues/356)) ([b03ab10](https://github.com/dunay2/dvt/commit/b03ab10b8ee439f97af1e307e4d2e75f41b6d73a))
* **adapters:** Finalize outbox worker extraction and ownership hardening ([#449](https://github.com/dunay2/dvt/issues/449)) ([88c35aa](https://github.com/dunay2/dvt/commit/88c35aa929f5ce99f4ca294349e862696683d530))
* **adapters:** Implement G4 T4-4 traceability compiled-code lineage module ([#371](https://github.com/dunay2/dvt/issues/371)) ([9a55274](https://github.com/dunay2/dvt/commit/9a552745192c74861dbbbf4b15d03116096107a6))
* **adapters:** Implement PostgreSQL persistence and Issue [#6](https://github.com/dunay2/dvt/issues/6) docs ([#248](https://github.com/dunay2/dvt/issues/248)) ([1f0186b](https://github.com/dunay2/dvt/commit/1f0186b41374e67283160c3be6e40b2fd500b021))
* **adapters:** Temporal adapter implementation (core) ([cc5581b](https://github.com/dunay2/dvt/commit/cc5581bf6ad6da094101beb604e7e112a9455f6b))
* **adapters:** ValidatingAdapter MVP + tests (wrap startRun) ([4422014](https://github.com/dunay2/dvt/commit/4422014210f6a43bd5b147e6625d4b472a1496b6))
* add contract testing scripts and infrastructure ([6fe7ff1](https://github.com/dunay2/dvt/commit/6fe7ff1b5a41e47199ae8a74a2b3cbd9f073d097))
* agregar package.json y configurar npm para el proyecto ([c9ac38a](https://github.com/dunay2/dvt/commit/c9ac38a4ed2a9ba7e520bab814063a7b17ded317))
* **ci:** add comprehensive quality tooling and documentation improvements ([044a180](https://github.com/dunay2/dvt/commit/044a180f86068e5010c11bafc74b38c76cd50c92))
* **ci:** Add modular ARC policy traceability (ADR-0000c) ([#368](https://github.com/dunay2/dvt/issues/368)) ([35b3596](https://github.com/dunay2/dvt/commit/35b35967b66a51b9d049585b633b1c8f5344eeb9))
* Close temporal operational observability gaps ([#400](https://github.com/dunay2/dvt/issues/400)) ([d358fd4](https://github.com/dunay2/dvt/commit/d358fd4ccdc39f1417e8e143f33fa8e0e1002742))
* complete Phase 1 implementation roadmap with epics and automation ([e4813e8](https://github.com/dunay2/dvt/commit/e4813e83d11c6e5dcd97127bb29d049c19c33451))
* **contracts:** add CanvasState v1 schema for issue [#220](https://github.com/dunay2/dvt/issues/220) ([#247](https://github.com/dunay2/dvt/issues/247)) ([79ddab1](https://github.com/dunay2/dvt/commit/79ddab1fd40829b54021aa9ef5f2ca4b35fad864))
* **contracts:** Add glossary usage validator (issue [#226](https://github.com/dunay2/dvt/issues/226)) ([#255](https://github.com/dunay2/dvt/issues/255)) ([1133257](https://github.com/dunay2/dvt/commit/1133257b8a3e0f8ee62a719b661a5e9da00c1bb2))
* **contracts:** add ProvenanceEvent v1 schema for issue [#221](https://github.com/dunay2/dvt/issues/221) ([#249](https://github.com/dunay2/dvt/issues/249)) ([6a0a9b1](https://github.com/dunay2/dvt/commit/6a0a9b1797e396d0ee1b4cec0565b1d16e4caec0))
* **contracts:** Add reference validation script (issue [#228](https://github.com/dunay2/dvt/issues/228)) ([#253](https://github.com/dunay2/dvt/issues/253)) ([785a4e4](https://github.com/dunay2/dvt/commit/785a4e433d2415859fd05dfb265183808fedc763))
* **contracts:** Add RFC2119 validator in warning mode (issue [#229](https://github.com/dunay2/dvt/issues/229)) ([#252](https://github.com/dunay2/dvt/issues/252)) ([0691798](https://github.com/dunay2/dvt/commit/069179883f3487a359ffc11e2d0bd13e94d3f17b))
* **contracts:** Add runtime validation at API boundaries using Zod ([#196](https://github.com/dunay2/dvt/issues/196)) ([f08acf6](https://github.com/dunay2/dvt/commit/f08acf639660ecc71c0d8a5075750353e829a97f))
* **contracts:** Artifact store port and typed compiled code refs ([#384](https://github.com/dunay2/dvt/issues/384)) ([2687b47](https://github.com/dunay2/dvt/commit/2687b47cd9a5575edb3d0bb0404b4c07f7f11f3b))
* **contracts:** Complete Issue [#2](https://github.com/dunay2/dvt/issues/2) contract alignment ([#65](https://github.com/dunay2/dvt/issues/65)) ([e6eb2a0](https://github.com/dunay2/dvt/commit/e6eb2a0ea8b528db0d8aa707b2177c537d69a0b6))
* **contracts:** Promote core exports and authorization error ([a756222](https://github.com/dunay2/dvt/commit/a756222ba185b60ef02aa834ca914a032e809b43))
* **contracts:** reapply PR [#234](https://github.com/dunay2/dvt/issues/234) changes on top of main ([#236](https://github.com/dunay2/dvt/issues/236)) ([8486f36](https://github.com/dunay2/dvt/commit/8486f36f9eade484cf38584ebcebf6ed72bd797b))
* **contracts:** Validate executable TypeScript examples ([#251](https://github.com/dunay2/dvt/issues/251)) ([62f1eb1](https://github.com/dunay2/dvt/commit/62f1eb1ecbc77c0fb96c9f795ec99dc93c0dcc23))
* **ddd-cqrs:** DDD/CQRS package skeletons and docs updates ([#284](https://github.com/dunay2/dvt/issues/284)) ([5229c04](https://github.com/dunay2/dvt/commit/5229c043c4689adfd3070ff383d762eb97caf3a3))
* **docs:** Normalize Decision node properties in English ([#215](https://github.com/dunay2/dvt/issues/215)) ([6d65f82](https://github.com/dunay2/dvt/commit/6d65f8239df82050d207f9fafad642210c48774c))
* **engine:** Activate workflows with v2 run events and transactional bootstrap ([#274](https://github.com/dunay2/dvt/issues/274)) ([c914d55](https://github.com/dunay2/dvt/commit/c914d55c0c83518799c5e8a7de0c97e9376aa97a))
* **engine:** Add ADR-0030 reconciliation follow-ups without regressions ([#346](https://github.com/dunay2/dvt/issues/346)) ([6c85a2e](https://github.com/dunay2/dvt/commit/6c85a2e9ac4b370c16afb31f220005f247756d7f))
* **engine:** Add provider selection and authorization error support ([38a2df2](https://github.com/dunay2/dvt/commit/38a2df255bd454ed03fbc354d1a4a99b725a42ee))
* **engine:** Enforce determinism linting for Temporal workflows ([#195](https://github.com/dunay2/dvt/issues/195)) ([f086ab0](https://github.com/dunay2/dvt/commit/f086ab02d771d5c7e58f68cba3a0869c69f79e80)), closes [#4](https://github.com/dunay2/dvt/issues/4)
* **engine:** Formalize snapshot recovery and startup hardening ([#459](https://github.com/dunay2/dvt/issues/459)) ([4a88b41](https://github.com/dunay2/dvt/commit/4a88b4155e0f789e0084c872330cba55f551b381))
* **engine:** Migrate observability and intent lifecycle to current main baseline ([#333](https://github.com/dunay2/dvt/issues/333)) ([875a806](https://github.com/dunay2/dvt/commit/875a806cd003a5fe5f9522cd71c97f341fa184c9))
* **engine:** Migrate observability and intent lifecycle to current main baseline ([#335](https://github.com/dunay2/dvt/issues/335)) ([40f031c](https://github.com/dunay2/dvt/commit/40f031ce4ad0bfbcb01ef81314b7cb14e4b6d312))
* **engine:** Promote dependsOn to shared execution plan contract ([#241](https://github.com/dunay2/dvt/issues/241)) ([7d259ae](https://github.com/dunay2/dvt/commit/7d259ae0494c2d23ac3d0f3d1fa1db1d0fc745f3))
* **engine:** robust runtime validation adapter with strict error mapping ([5b11d30](https://github.com/dunay2/dvt/commit/5b11d3069fafd8c51720d609bf7dfd450185a316))
* **g5:** Harden standalone outbox worker service ([#421](https://github.com/dunay2/dvt/issues/421)) ([edd4c92](https://github.com/dunay2/dvt/commit/edd4c92e03b6087dbea57f8f55b725169338d7c0))
* implement outbox delivery worker for at-least-once event delivery ([5530358](https://github.com/dunay2/dvt/commit/55303586e5b768164456100fe61a1ba115f0127f))
* implement outbox delivery worker with comprehensive tests ([45a7f78](https://github.com/dunay2/dvt/commit/45a7f78b5592c0aae5269648e80aa63c79d21975))
* implement TypeScript types for engine contracts ([aa93cf3](https://github.com/dunay2/dvt/commit/aa93cf333f6cf060ed318a94d009b15ac8700d5b))
* implement TypeScript types for engine contracts ([090be4e](https://github.com/dunay2/dvt/commit/090be4e9cd97f50b76827f09db71ba58c3534ae0))
* Phase 2 - Projector and Engine adapter contracts ([#56](https://github.com/dunay2/dvt/issues/56)) ([81bfec8](https://github.com/dunay2/dvt/commit/81bfec85d59eb1b20be88fecd805dcbb75c44ebd))
* **planner:** Add compiledCodeRef enrichment pipeline (G4 T4.2) ([#362](https://github.com/dunay2/dvt/issues/362)) ([89ab09f](https://github.com/dunay2/dvt/commit/89ab09f6c8dac1a6a8eab7a8a6572dc8da9b65eb))
* Promote AuthorizationError and provider selection core exports ([39585cb](https://github.com/dunay2/dvt/commit/39585cbef4598e17e587a11b65b6adf60e394cc3))
* **security:** add issue template for THREAT_MODEL.md v1.4 update ([471e674](https://github.com/dunay2/dvt/commit/471e674b253cba24934160cc56badd326e441573))
* **state-store:** Implement issue [#6](https://github.com/dunay2/dvt/issues/6) postgres adapter foundation ([#202](https://github.com/dunay2/dvt/issues/202)) ([b112354](https://github.com/dunay2/dvt/commit/b1123545e9ef0e1e669d64519ea6a1c916553a6a))
* **temporal:** deterministic continue-as-new policy for [#15](https://github.com/dunay2/dvt/issues/15) (slice 3) ([#242](https://github.com/dunay2/dvt/issues/242)) ([084fe78](https://github.com/dunay2/dvt/commit/084fe78694ddac73c0e84ffb37993e114c1d22e9))
* **temporal:** deterministic DAG-layer scheduler slice for [#15](https://github.com/dunay2/dvt/issues/15) ([#240](https://github.com/dunay2/dvt/issues/240)) ([941670a](https://github.com/dunay2/dvt/commit/941670a944047ab9a29681b2cef433fa6c93d0d7))
* **traceability:** Govern OpenLineage facet contracts ([#415](https://github.com/dunay2/dvt/issues/415)) ([3e738e0](https://github.com/dunay2/dvt/commit/3e738e0d350b3b0318e299052824e15574930566))
* TypeScript project structure with adapter-agnostic contracts ([566f707](https://github.com/dunay2/dvt/commit/566f70746e52f2f485fa5a82966a007843da2eab)), closes [#2](https://github.com/dunay2/dvt/issues/2)
* TypeScript project structure with adapter-agnostic contracts ([#55](https://github.com/dunay2/dvt/issues/55)) ([566f707](https://github.com/dunay2/dvt/commit/566f70746e52f2f485fa5a82966a007843da2eab))
* U2 temporal lookup run ref ([#352](https://github.com/dunay2/dvt/issues/352)) ([ba0df13](https://github.com/dunay2/dvt/commit/ba0df13b5ae792177ce7417c66773ff998b0df97))

### Bug Fixes

* **adapter-postgres:** quote stale snapshot schema ([#468](https://github.com/dunay2/dvt/issues/468)) ([5d7c1d0](https://github.com/dunay2/dvt/commit/5d7c1d044d5f96c3c503e8414d08e46a1d4c0524))
* **adapters:** Corrige advertencias SonarQube y tipado ([#355](https://github.com/dunay2/dvt/issues/355)) ([d353e5a](https://github.com/dunay2/dvt/commit/d353e5a70242c641122638f1daa1542bc48b63fc))
* **adapters:** Harden outbox worker runtime lifecycle ([d2544c6](https://github.com/dunay2/dvt/commit/d2544c64484cf7c2012d154e5f2e54800cd6bd49))
* add .eslintignore to exclude test files from type-aware linting ([33b3c23](https://github.com/dunay2/dvt/commit/33b3c232a6f9e1564eeccd445a191cfe5782c01c))
* address code review feedback ([9c81f2b](https://github.com/dunay2/dvt/commit/9c81f2b08f27569175c444c059bcf082d34a62fa))
* ADR-0031 tenant isolation for adapter-postgres ([#342](https://github.com/dunay2/dvt/issues/342)) ([45a40c1](https://github.com/dunay2/dvt/commit/45a40c17469a4e9067d0618287dc69519d6a5e7a))
* agregar scripts placeholder para workflow engine y simplificar config markdownlint ([f9fec6b](https://github.com/dunay2/dvt/commit/f9fec6ba888d67ae22377bcd5ab63b4e686f0079))
* align spacing in .golden/README.md with main branch ([0e68a10](https://github.com/dunay2/dvt/commit/0e68a1047f298ad1f0014b17e2370f58c3202f6f))
* **api:** Build observability packages before API tests ([#351](https://github.com/dunay2/dvt/issues/351)) ([70793e1](https://github.com/dunay2/dvt/commit/70793e16f962a69e7a2542167e6fe8b326a1f813))
* aplicar auto-fix de markdownlint para corregir formato ([e01bc8a](https://github.com/dunay2/dvt/commit/e01bc8a7954208d9b1461afa473f59ad787a64b9))
* apply Prettier formatting to all files ([97b0e5d](https://github.com/dunay2/dvt/commit/97b0e5d56d51ed963005981bec51aacfb6cb9821))
* **ci:** Avoid incompatible Vitest ESLint plugin load ([21c5620](https://github.com/dunay2/dvt/commit/21c5620b239d298f4e8f1c21c20ebcbab228c39f))
* **ci:** Ensure contracts package is built before engine tests ([#273](https://github.com/dunay2/dvt/issues/273)) ([4851e1b](https://github.com/dunay2/dvt/commit/4851e1bf05a4e085b52e748f3abbe901ef4d0271))
* **ci:** Ensure contracts package is built before engine tests ([#281](https://github.com/dunay2/dvt/issues/281)) ([9cd8e70](https://github.com/dunay2/dvt/commit/9cd8e70b2a017e1fbc2166ba3e17d428d56c6a9e))
* **ci:** Restore @dvt/crypto resolution and normalize run context ([#337](https://github.com/dunay2/dvt/issues/337)) ([9435259](https://github.com/dunay2/dvt/commit/943525933e2ae28137d1bfc4787041cd0bda66dd))
* **ci:** Stabilize main quality checks after docs merge ([#349](https://github.com/dunay2/dvt/issues/349)) ([cb7a734](https://github.com/dunay2/dvt/commit/cb7a7348605ef53de10e781de374e73823bc86d0))
* **ci:** Use github.rest.pulls.listFiles in PR Quality Gate detect_changes step ([0676d0b](https://github.com/dunay2/dvt/commit/0676d0bc2b10d7a7b0277343480fe126e4823577))
* **contracts:** Add workflows/errors and exports ([90717b0](https://github.com/dunay2/dvt/commit/90717b0c201a8a70e6d506986a000273928b5a22))
* **contracts:** Align golden hash generator with baseline contract ([#350](https://github.com/dunay2/dvt/issues/350)) ([7a2e226](https://github.com/dunay2/dvt/commit/7a2e226104bfda2fd804b7fb893f985eb839106f))
* **contracts:** Default message param in ValidationException.fromZodError ([6891a97](https://github.com/dunay2/dvt/commit/6891a9750a943e65c3289c557c0e30e1482a67c5))
* **contracts:** Wire runtime boundary validation in active engine entry points ([#204](https://github.com/dunay2/dvt/issues/204)) ([e47e4f0](https://github.com/dunay2/dvt/commit/e47e4f00481fef2d4949af7b13db48850f61f007))
* corregir enlaces rotos en adapters y arreglar validaciÃ³n de contratos normativos (grep -F para bÃºsqueda literal) ([6a63ca8](https://github.com/dunay2/dvt/commit/6a63ca8dd6cf0b4b2d27c859b43ab8499354038f))
* corregir enlaces rotos en IWorkflowEngine.v1.md (capabilities/ y extensions/ paths) ([b51b4b0](https://github.com/dunay2/dvt/commit/b51b4b0f29716c207fd6f9868254dca4526a5736))
* corregir enlaces rotos en VERSIONING.md y deshabilitar temporalmente validaciÃ³n TypeScript (demasiado estricta para pseudocÃ³digo) ([0910e02](https://github.com/dunay2/dvt/commit/0910e0284b870440d24f5ca7e00f7fdbd9071216))
* corregir errores markdownlint en MIGRATION_GUIDE y CONTRIBUTING ([f03d1c1](https://github.com/dunay2/dvt/commit/f03d1c1e91abef3300d46f7f450e9d15b88fd349))
* corregir lÃ­neas &gt;120 caracteres en archivos crÃ­ticos (MD013) ([9a1e258](https://github.com/dunay2/dvt/commit/9a1e25847a83ca9bd8f054a106053993c04f72a7))
* corregir MD051 y MD013 en MIGRATION_GUIDE y CONTRIBUTING ([a4e9ad4](https://github.com/dunay2/dvt/commit/a4e9ad442d03b24b4349144898ee6e1aaca7326e))
* deshabilitar reglas adicionales de markdownlint (MD003, MD009, MD012, MD034, MD036, MD051) ([07715fc](https://github.com/dunay2/dvt/commit/07715fc10d43c583057e9e395b386be67a8c7904))
* deshabilitar reglas estrictas de markdownlint (MD022, MD026, MD031, MD032, MD040, MD047, MD060) ([515848b](https://github.com/dunay2/dvt/commit/515848b6d12a6144d726585c19bc95f4d7fde7b9))
* **docs:** avoid broken-link false positive in CONTRACT_TEMPLATE.v1.md (issue [#224](https://github.com/dunay2/dvt/issues/224)) ([#246](https://github.com/dunay2/dvt/issues/246)) ([fb11ffc](https://github.com/dunay2/dvt/commit/fb11ffc4cac9e73d087c07248d6b6d7bbdb6dcdb))
* **docs:** Extract normative security invariants from THREAT_MODEL [#63](https://github.com/dunay2/dvt/issues/63) ([#64](https://github.com/dunay2/dvt/issues/64)) ([dae7055](https://github.com/dunay2/dvt/commit/dae7055b9435225a592e130f10837528d46cbf9a))
* **engine:** Add resilience hardening for WorkflowEngine ([#206](https://github.com/dunay2/dvt/issues/206)) ([ec0261a](https://github.com/dunay2/dvt/commit/ec0261af4b96a283b0bc9c3d396b88862231f73d))
* **engine:** Add timeouts and reduce signal complexity on runtime boundaries ([#205](https://github.com/dunay2/dvt/issues/205)) ([6b3493d](https://github.com/dunay2/dvt/commit/6b3493dd7afab6f951b1c00cbd946ed849b9f740))
* **engine:** Enforce ESLint import order and type grouping in validatingAdapter.test.ts ([c7ce279](https://github.com/dunay2/dvt/commit/c7ce279a7d58633da1a6d2dd929f97cded61ebc0))
* **engine:** Harden bootstrap ordering and projector transitions ([#452](https://github.com/dunay2/dvt/issues/452)) ([4a5d104](https://github.com/dunay2/dvt/commit/4a5d1042c6ba2698f7aced053f5a339ffb514f1e))
* **engine:** Harden G3 reconciler bootstrap and stabilize CI ([#360](https://github.com/dunay2/dvt/issues/360)) ([d7f07a5](https://github.com/dunay2/dvt/commit/d7f07a5d5f470fca437c2f9871e0c22f8922dbf5))
* **engine:** Harden outbox ordering and correctness ([#444](https://github.com/dunay2/dvt/issues/444)) ([8b79a98](https://github.com/dunay2/dvt/commit/8b79a980775329a3f070dda485b30496981fa7f3))
* **engine:** Inline AuthorizationError to avoid contracts entry resolution ([8c00a4d](https://github.com/dunay2/dvt/commit/8c00a4db8eed4f4973821f1f708757fce7ac475d))
* **engine:** Remove process.env defaults from provider selection ([#197](https://github.com/dunay2/dvt/issues/197)) ([c5d521a](https://github.com/dunay2/dvt/commit/c5d521a75a937bccd5eadfaa302107000b8ec8c5))
* **engine:** Robust default provider selection and reduce complexity ([#200](https://github.com/dunay2/dvt/issues/200)) ([4ddf2cc](https://github.com/dunay2/dvt/commit/4ddf2ccb5f1005ffdf8133b19f2ed7a8a0edcf16))
* **outbox:** accurate metrics + ordering ([412dbc3](https://github.com/dunay2/dvt/commit/412dbc39647eb2002438325e67a465f50c450350))
* remover cache npm del workflow y comentar enlace a Conductor EnginePolicies (no existe aÃºn) ([b86e220](https://github.com/dunay2/dvt/commit/b86e220bfafd50c4130d3db53242c6205abaa48d))
* Resolve engine contracts path mapping to dist declarations ([#116](https://github.com/dunay2/dvt/issues/116)) ([ca59788](https://github.com/dunay2/dvt/commit/ca597886f1ed10246c0608075baeb8f1fe36fa2e))
* resolve merge conflict in .golden/README.md ([db41a99](https://github.com/dunay2/dvt/commit/db41a990bc173c8ed57be095300fb81ee1619bc4))
* simplificar reglas de markdownlint para enfoque en errores crÃ­ticos ([09713be](https://github.com/dunay2/dvt/commit/09713be57a569396b71242eca96603b4e380019b))
* Stabilize auth runtime and planner changes ([#396](https://github.com/dunay2/dvt/issues/396)) ([2a39101](https://github.com/dunay2/dvt/commit/2a39101bc5d1abf9921c3e46f300d39cdbdba039))
* **state-store:** Add migration 002 for claimed_at/index parity (2026-02-19 22:49 UTC) ([#259](https://github.com/dunay2/dvt/issues/259)) ([52f6b3b](https://github.com/dunay2/dvt/commit/52f6b3b814c91e0112261772009cdac1d87c0e8c))
* **temporal:** Align logical and engine attempt semantics ([#238](https://github.com/dunay2/dvt/issues/238)) ([65d5950](https://github.com/dunay2/dvt/commit/65d59508388aed43e8e40eba085fb06acfca6440))
* **temporal:** Require explicit env injection for config loader ([#198](https://github.com/dunay2/dvt/issues/198)) ([567a835](https://github.com/dunay2/dvt/commit/567a835568c3866557f3d765a1f536ed7d5185bc))
* **temporal:** Run existing tests for integration job ([2e16418](https://github.com/dunay2/dvt/commit/2e1641800b0633c689533d20f46df48789db937f))
* update pnpm version to 9 in all workflow files ([04de73b](https://github.com/dunay2/dvt/commit/04de73bf3ac4b4571c14ae9916080b58845709eb))
* use relative paths in JSDoc references ([e5c2996](https://github.com/dunay2/dvt/commit/e5c29960d05716ce5261782122d8e3ecc00d3118))
* **validation:** make formatZodPath robust for PropertyKey[] paths ([54bfeda](https://github.com/dunay2/dvt/commit/54bfeda334cc1f1f2f0250d1acc47ffbc11938d2))
## [3.5.1](https://github.com/dunay2/dvt/compare/v3.5.0...v3.5.1) (2026-03-15)

### Bug Fixes

* **adapter-postgres:** quote stale snapshot schema ([#468](https://github.com/dunay2/dvt/issues/468)) ([5d7c1d0](https://github.com/dunay2/dvt/commit/5d7c1d044d5f96c3c503e8414d08e46a1d4c0524))

## [3.5.0](https://github.com/dunay2/dvt/compare/v3.4.1...v3.5.0) (2026-03-15)

### Features

* **engine:** Formalize snapshot recovery and startup hardening ([#459](https://github.com/dunay2/dvt/issues/459)) ([4a88b41](https://github.com/dunay2/dvt/commit/4a88b4155e0f789e0084c872330cba55f551b381))

## [3.4.1](https://github.com/dunay2/dvt/compare/v3.4.0...v3.4.1) (2026-03-14)

### Bug Fixes

* **engine:** Harden bootstrap ordering and projector transitions ([#452](https://github.com/dunay2/dvt/issues/452)) ([4a5d104](https://github.com/dunay2/dvt/commit/4a5d1042c6ba2698f7aced053f5a339ffb514f1e))

## [3.4.0](https://github.com/dunay2/dvt/compare/v3.3.2...v3.4.0) (2026-03-14)

### Features

* **adapters:** Finalize outbox worker extraction and ownership hardening ([#449](https://github.com/dunay2/dvt/issues/449)) ([88c35aa](https://github.com/dunay2/dvt/commit/88c35aa929f5ce99f4ca294349e862696683d530))

## [3.3.2](https://github.com/dunay2/dvt/compare/v3.3.1...v3.3.2) (2026-03-10)

### Bug Fixes

* **engine:** Harden outbox ordering and correctness ([#444](https://github.com/dunay2/dvt/issues/444)) ([8b79a98](https://github.com/dunay2/dvt/commit/8b79a980775329a3f070dda485b30496981fa7f3))

## [3.3.1](https://github.com/dunay2/dvt/compare/v3.3.0...v3.3.1) (2026-03-10)

### Bug Fixes

* **adapters:** Harden outbox worker runtime lifecycle ([d2544c6](https://github.com/dunay2/dvt/commit/d2544c64484cf7c2012d154e5f2e54800cd6bd49))
* **ci:** Avoid incompatible Vitest ESLint plugin load ([21c5620](https://github.com/dunay2/dvt/commit/21c5620b239d298f4e8f1c21c20ebcbab228c39f))

## [3.3.0](https://github.com/dunay2/dvt/compare/v3.2.0...v3.3.0) (2026-03-09)

### Features

* **g5:** Harden standalone outbox worker service ([#421](https://github.com/dunay2/dvt/issues/421)) ([edd4c92](https://github.com/dunay2/dvt/commit/edd4c92e03b6087dbea57f8f55b725169338d7c0))

## [3.2.0](https://github.com/dunay2/dvt/compare/v3.1.0...v3.2.0) (2026-03-08)

### Features

* **traceability:** Govern OpenLineage facet contracts ([#415](https://github.com/dunay2/dvt/issues/415)) ([3e738e0](https://github.com/dunay2/dvt/commit/3e738e0d350b3b0318e299052824e15574930566))

## [3.1.0](https://github.com/dunay2/dvt/compare/v3.0.1...v3.1.0) (2026-03-08)

### Features

* Close temporal operational observability gaps ([#400](https://github.com/dunay2/dvt/issues/400)) ([d358fd4](https://github.com/dunay2/dvt/commit/d358fd4ccdc39f1417e8e143f33fa8e0e1002742))

## [3.0.1](https://github.com/dunay2/dvt/compare/v3.0.0...v3.0.1) (2026-03-08)

### Bug Fixes

* Stabilize auth runtime and planner changes ([#396](https://github.com/dunay2/dvt/issues/396)) ([2a39101](https://github.com/dunay2/dvt/commit/2a39101bc5d1abf9921c3e46f300d39cdbdba039))

## [3.0.0](https://github.com/dunay2/dvt/compare/v2.4.9...v3.0.0) (2026-03-08)

### âš  BREAKING CHANGES

* **engine:** Adapters must be wrapped with ValidatingAdapter for runtime validation boundary enforcement
* **contracts:** EngineRunRef.runId now REQUIRED (was optional)

### Features

* **adapter-temporal:** Complete T4-3 compiledCodeRef propagation ([#374](https://github.com/dunay2/dvt/issues/374)) ([7f04e42](https://github.com/dunay2/dvt/commit/7f04e427e3aec4c936adfcbea46c36d50ae433c8))
* **adapters:** Add G3/G4 planning docs and initial Postgres intent store ([#356](https://github.com/dunay2/dvt/issues/356)) ([b03ab10](https://github.com/dunay2/dvt/commit/b03ab10b8ee439f97af1e307e4d2e75f41b6d73a))
* **adapters:** Implement G4 T4-4 traceability compiled-code lineage module ([#371](https://github.com/dunay2/dvt/issues/371)) ([9a55274](https://github.com/dunay2/dvt/commit/9a552745192c74861dbbbf4b15d03116096107a6))
* **adapters:** Implement PostgreSQL persistence and Issue [#6](https://github.com/dunay2/dvt/issues/6) docs ([#248](https://github.com/dunay2/dvt/issues/248)) ([1f0186b](https://github.com/dunay2/dvt/commit/1f0186b41374e67283160c3be6e40b2fd500b021))
* **adapters:** Temporal adapter implementation (core) ([cc5581b](https://github.com/dunay2/dvt/commit/cc5581bf6ad6da094101beb604e7e112a9455f6b))
* **adapters:** ValidatingAdapter MVP + tests (wrap startRun) ([4422014](https://github.com/dunay2/dvt/commit/4422014210f6a43bd5b147e6625d4b472a1496b6))
* **ci:** Add modular ARC policy traceability (ADR-0000c) ([#368](https://github.com/dunay2/dvt/issues/368)) ([35b3596](https://github.com/dunay2/dvt/commit/35b35967b66a51b9d049585b633b1c8f5344eeb9))
* **contracts:** add CanvasState v1 schema for issue [#220](https://github.com/dunay2/dvt/issues/220) ([#247](https://github.com/dunay2/dvt/issues/247)) ([79ddab1](https://github.com/dunay2/dvt/commit/79ddab1fd40829b54021aa9ef5f2ca4b35fad864))
* **contracts:** Add glossary usage validator (issue [#226](https://github.com/dunay2/dvt/issues/226)) ([#255](https://github.com/dunay2/dvt/issues/255)) ([1133257](https://github.com/dunay2/dvt/commit/1133257b8a3e0f8ee62a719b661a5e9da00c1bb2))
* **contracts:** add ProvenanceEvent v1 schema for issue [#221](https://github.com/dunay2/dvt/issues/221) ([#249](https://github.com/dunay2/dvt/issues/249)) ([6a0a9b1](https://github.com/dunay2/dvt/commit/6a0a9b1797e396d0ee1b4cec0565b1d16e4caec0))
* **contracts:** Add reference validation script (issue [#228](https://github.com/dunay2/dvt/issues/228)) ([#253](https://github.com/dunay2/dvt/issues/253)) ([785a4e4](https://github.com/dunay2/dvt/commit/785a4e433d2415859fd05dfb265183808fedc763))
* **contracts:** Add RFC2119 validator in warning mode (issue [#229](https://github.com/dunay2/dvt/issues/229)) ([#252](https://github.com/dunay2/dvt/issues/252)) ([0691798](https://github.com/dunay2/dvt/commit/069179883f3487a359ffc11e2d0bd13e94d3f17b))
* **contracts:** Add runtime validation at API boundaries using Zod ([#196](https://github.com/dunay2/dvt/issues/196)) ([f08acf6](https://github.com/dunay2/dvt/commit/f08acf639660ecc71c0d8a5075750353e829a97f))
* **contracts:** Artifact store port and typed compiled code refs ([#384](https://github.com/dunay2/dvt/issues/384)) ([2687b47](https://github.com/dunay2/dvt/commit/2687b47cd9a5575edb3d0bb0404b4c07f7f11f3b))
* **contracts:** Complete Issue [#2](https://github.com/dunay2/dvt/issues/2) contract alignment ([#65](https://github.com/dunay2/dvt/issues/65)) ([e6eb2a0](https://github.com/dunay2/dvt/commit/e6eb2a0ea8b528db0d8aa707b2177c537d69a0b6))
* **contracts:** Promote core exports and authorization error ([a756222](https://github.com/dunay2/dvt/commit/a756222ba185b60ef02aa834ca914a032e809b43))
* **contracts:** reapply PR [#234](https://github.com/dunay2/dvt/issues/234) changes on top of main ([#236](https://github.com/dunay2/dvt/issues/236)) ([8486f36](https://github.com/dunay2/dvt/commit/8486f36f9eade484cf38584ebcebf6ed72bd797b))
* **contracts:** Validate executable TypeScript examples ([#251](https://github.com/dunay2/dvt/issues/251)) ([62f1eb1](https://github.com/dunay2/dvt/commit/62f1eb1ecbc77c0fb96c9f795ec99dc93c0dcc23))
* **ddd-cqrs:** DDD/CQRS package skeletons and docs updates ([#284](https://github.com/dunay2/dvt/issues/284)) ([5229c04](https://github.com/dunay2/dvt/commit/5229c043c4689adfd3070ff383d762eb97caf3a3))
* **docs:** Normalize Decision node properties in English ([#215](https://github.com/dunay2/dvt/issues/215)) ([6d65f82](https://github.com/dunay2/dvt/commit/6d65f8239df82050d207f9fafad642210c48774c))
* **engine:** Activate workflows with v2 run events and transactional bootstrap ([#274](https://github.com/dunay2/dvt/issues/274)) ([c914d55](https://github.com/dunay2/dvt/commit/c914d55c0c83518799c5e8a7de0c97e9376aa97a))
* **engine:** Add ADR-0030 reconciliation follow-ups without regressions ([#346](https://github.com/dunay2/dvt/issues/346)) ([6c85a2e](https://github.com/dunay2/dvt/commit/6c85a2e9ac4b370c16afb31f220005f247756d7f))
* **engine:** Add provider selection and authorization error support ([38a2df2](https://github.com/dunay2/dvt/commit/38a2df255bd454ed03fbc354d1a4a99b725a42ee))
* **engine:** Enforce determinism linting for Temporal workflows ([#195](https://github.com/dunay2/dvt/issues/195)) ([f086ab0](https://github.com/dunay2/dvt/commit/f086ab02d771d5c7e58f68cba3a0869c69f79e80)), closes [#4](https://github.com/dunay2/dvt/issues/4)
* **engine:** Migrate observability and intent lifecycle to current main baseline ([#333](https://github.com/dunay2/dvt/issues/333)) ([875a806](https://github.com/dunay2/dvt/commit/875a806cd003a5fe5f9522cd71c97f341fa184c9))
* **engine:** Migrate observability and intent lifecycle to current main baseline ([#335](https://github.com/dunay2/dvt/issues/335)) ([40f031c](https://github.com/dunay2/dvt/commit/40f031ce4ad0bfbcb01ef81314b7cb14e4b6d312))
* **engine:** Promote dependsOn to shared execution plan contract ([#241](https://github.com/dunay2/dvt/issues/241)) ([7d259ae](https://github.com/dunay2/dvt/commit/7d259ae0494c2d23ac3d0f3d1fa1db1d0fc745f3))
* **engine:** robust runtime validation adapter with strict error mapping ([5b11d30](https://github.com/dunay2/dvt/commit/5b11d3069fafd8c51720d609bf7dfd450185a316))
* **planner:** Add compiledCodeRef enrichment pipeline (G4 T4.2) ([#362](https://github.com/dunay2/dvt/issues/362)) ([89ab09f](https://github.com/dunay2/dvt/commit/89ab09f6c8dac1a6a8eab7a8a6572dc8da9b65eb))
* Promote AuthorizationError and provider selection core exports ([39585cb](https://github.com/dunay2/dvt/commit/39585cbef4598e17e587a11b65b6adf60e394cc3))
* **state-store:** Implement issue [#6](https://github.com/dunay2/dvt/issues/6) postgres adapter foundation ([#202](https://github.com/dunay2/dvt/issues/202)) ([b112354](https://github.com/dunay2/dvt/commit/b1123545e9ef0e1e669d64519ea6a1c916553a6a))
* **temporal:** deterministic continue-as-new policy for [#15](https://github.com/dunay2/dvt/issues/15) (slice 3) ([#242](https://github.com/dunay2/dvt/issues/242)) ([084fe78](https://github.com/dunay2/dvt/commit/084fe78694ddac73c0e84ffb37993e114c1d22e9))
* **temporal:** deterministic DAG-layer scheduler slice for [#15](https://github.com/dunay2/dvt/issues/15) ([#240](https://github.com/dunay2/dvt/issues/240)) ([941670a](https://github.com/dunay2/dvt/commit/941670a944047ab9a29681b2cef433fa6c93d0d7))
* U2 temporal lookup run ref ([#352](https://github.com/dunay2/dvt/issues/352)) ([ba0df13](https://github.com/dunay2/dvt/commit/ba0df13b5ae792177ce7417c66773ff998b0df97))

### Bug Fixes

* **adapters:** Corrige advertencias SonarQube y tipado ([#355](https://github.com/dunay2/dvt/issues/355)) ([d353e5a](https://github.com/dunay2/dvt/commit/d353e5a70242c641122638f1daa1542bc48b63fc))
* ADR-0031 tenant isolation for adapter-postgres ([#342](https://github.com/dunay2/dvt/issues/342)) ([45a40c1](https://github.com/dunay2/dvt/commit/45a40c17469a4e9067d0618287dc69519d6a5e7a))
* **api:** Build observability packages before API tests ([#351](https://github.com/dunay2/dvt/issues/351)) ([70793e1](https://github.com/dunay2/dvt/commit/70793e16f962a69e7a2542167e6fe8b326a1f813))
* **ci:** Ensure contracts package is built before engine tests ([#273](https://github.com/dunay2/dvt/issues/273)) ([4851e1b](https://github.com/dunay2/dvt/commit/4851e1bf05a4e085b52e748f3abbe901ef4d0271))
* **ci:** Ensure contracts package is built before engine tests ([#281](https://github.com/dunay2/dvt/issues/281)) ([9cd8e70](https://github.com/dunay2/dvt/commit/9cd8e70b2a017e1fbc2166ba3e17d428d56c6a9e))
* **ci:** Restore @dvt/crypto resolution and normalize run context ([#337](https://github.com/dunay2/dvt/issues/337)) ([9435259](https://github.com/dunay2/dvt/commit/943525933e2ae28137d1bfc4787041cd0bda66dd))
* **ci:** Stabilize main quality checks after docs merge ([#349](https://github.com/dunay2/dvt/issues/349)) ([cb7a734](https://github.com/dunay2/dvt/commit/cb7a7348605ef53de10e781de374e73823bc86d0))
* **ci:** Use github.rest.pulls.listFiles in PR Quality Gate detect_changes step ([0676d0b](https://github.com/dunay2/dvt/commit/0676d0bc2b10d7a7b0277343480fe126e4823577))
* **contracts:** Add workflows/errors and exports ([90717b0](https://github.com/dunay2/dvt/commit/90717b0c201a8a70e6d506986a000273928b5a22))
* **contracts:** Align golden hash generator with baseline contract ([#350](https://github.com/dunay2/dvt/issues/350)) ([7a2e226](https://github.com/dunay2/dvt/commit/7a2e226104bfda2fd804b7fb893f985eb839106f))
* **contracts:** Default message param in ValidationException.fromZodError ([6891a97](https://github.com/dunay2/dvt/commit/6891a9750a943e65c3289c557c0e30e1482a67c5))
* **contracts:** Wire runtime boundary validation in active engine entry points ([#204](https://github.com/dunay2/dvt/issues/204)) ([e47e4f0](https://github.com/dunay2/dvt/commit/e47e4f00481fef2d4949af7b13db48850f61f007))
* **docs:** avoid broken-link false positive in CONTRACT_TEMPLATE.v1.md (issue [#224](https://github.com/dunay2/dvt/issues/224)) ([#246](https://github.com/dunay2/dvt/issues/246)) ([fb11ffc](https://github.com/dunay2/dvt/commit/fb11ffc4cac9e73d087c07248d6b6d7bbdb6dcdb))
* **engine:** Add resilience hardening for WorkflowEngine ([#206](https://github.com/dunay2/dvt/issues/206)) ([ec0261a](https://github.com/dunay2/dvt/commit/ec0261af4b96a283b0bc9c3d396b88862231f73d))
* **engine:** Add timeouts and reduce signal complexity on runtime boundaries ([#205](https://github.com/dunay2/dvt/issues/205)) ([6b3493d](https://github.com/dunay2/dvt/commit/6b3493dd7afab6f951b1c00cbd946ed849b9f740))
* **engine:** Enforce ESLint import order and type grouping in validatingAdapter.test.ts ([c7ce279](https://github.com/dunay2/dvt/commit/c7ce279a7d58633da1a6d2dd929f97cded61ebc0))
* **engine:** Harden G3 reconciler bootstrap and stabilize CI ([#360](https://github.com/dunay2/dvt/issues/360)) ([d7f07a5](https://github.com/dunay2/dvt/commit/d7f07a5d5f470fca437c2f9871e0c22f8922dbf5))
* **engine:** Inline AuthorizationError to avoid contracts entry resolution ([8c00a4d](https://github.com/dunay2/dvt/commit/8c00a4db8eed4f4973821f1f708757fce7ac475d))
* **engine:** Remove process.env defaults from provider selection ([#197](https://github.com/dunay2/dvt/issues/197)) ([c5d521a](https://github.com/dunay2/dvt/commit/c5d521a75a937bccd5eadfaa302107000b8ec8c5))
* **engine:** Robust default provider selection and reduce complexity ([#200](https://github.com/dunay2/dvt/issues/200)) ([4ddf2cc](https://github.com/dunay2/dvt/commit/4ddf2ccb5f1005ffdf8133b19f2ed7a8a0edcf16))
* Resolve engine contracts path mapping to dist declarations ([#116](https://github.com/dunay2/dvt/issues/116)) ([ca59788](https://github.com/dunay2/dvt/commit/ca597886f1ed10246c0608075baeb8f1fe36fa2e))
* **state-store:** Add migration 002 for claimed_at/index parity (2026-02-19 22:49 UTC) ([#259](https://github.com/dunay2/dvt/issues/259)) ([52f6b3b](https://github.com/dunay2/dvt/commit/52f6b3b814c91e0112261772009cdac1d87c0e8c))
* **temporal:** Align logical and engine attempt semantics ([#238](https://github.com/dunay2/dvt/issues/238)) ([65d5950](https://github.com/dunay2/dvt/commit/65d59508388aed43e8e40eba085fb06acfca6440))
* **temporal:** Require explicit env injection for config loader ([#198](https://github.com/dunay2/dvt/issues/198)) ([567a835](https://github.com/dunay2/dvt/commit/567a835568c3866557f3d765a1f536ed7d5185bc))
* **temporal:** Run existing tests for integration job ([2e16418](https://github.com/dunay2/dvt/commit/2e1641800b0633c689533d20f46df48789db937f))
* **validation:** make formatZodPath robust for PropertyKey[] paths ([54bfeda](https://github.com/dunay2/dvt/commit/54bfeda334cc1f1f2f0250d1acc47ffbc11938d2))

## [3.0.0](https://github.com/dunay2/dvt/compare/v2.4.9...v3.0.0) (2026-02-28)

### âš  BREAKING CHANGES

* **engine:** Adapters must be wrapped with ValidatingAdapter for runtime validation boundary enforcement
* **contracts:** EngineRunRef.runId now REQUIRED (was optional)

### Features

* **adapters:** Implement PostgreSQL persistence and Issue [#6](https://github.com/dunay2/dvt/issues/6) docs ([#248](https://github.com/dunay2/dvt/issues/248)) ([1f0186b](https://github.com/dunay2/dvt/commit/1f0186b41374e67283160c3be6e40b2fd500b021))
* **adapters:** Temporal adapter implementation (core) ([cc5581b](https://github.com/dunay2/dvt/commit/cc5581bf6ad6da094101beb604e7e112a9455f6b))
* **adapters:** ValidatingAdapter MVP + tests (wrap startRun) ([4422014](https://github.com/dunay2/dvt/commit/4422014210f6a43bd5b147e6625d4b472a1496b6))
* **contracts:** add CanvasState v1 schema for issue [#220](https://github.com/dunay2/dvt/issues/220) ([#247](https://github.com/dunay2/dvt/issues/247)) ([79ddab1](https://github.com/dunay2/dvt/commit/79ddab1fd40829b54021aa9ef5f2ca4b35fad864))
* **contracts:** Add glossary usage validator (issue [#226](https://github.com/dunay2/dvt/issues/226)) ([#255](https://github.com/dunay2/dvt/issues/255)) ([1133257](https://github.com/dunay2/dvt/commit/1133257b8a3e0f8ee62a719b661a5e9da00c1bb2))
* **contracts:** add ProvenanceEvent v1 schema for issue [#221](https://github.com/dunay2/dvt/issues/221) ([#249](https://github.com/dunay2/dvt/issues/249)) ([6a0a9b1](https://github.com/dunay2/dvt/commit/6a0a9b1797e396d0ee1b4cec0565b1d16e4caec0))
* **contracts:** Add reference validation script (issue [#228](https://github.com/dunay2/dvt/issues/228)) ([#253](https://github.com/dunay2/dvt/issues/253)) ([785a4e4](https://github.com/dunay2/dvt/commit/785a4e433d2415859fd05dfb265183808fedc763))
* **contracts:** Add RFC2119 validator in warning mode (issue [#229](https://github.com/dunay2/dvt/issues/229)) ([#252](https://github.com/dunay2/dvt/issues/252)) ([0691798](https://github.com/dunay2/dvt/commit/069179883f3487a359ffc11e2d0bd13e94d3f17b))
* **contracts:** Add runtime validation at API boundaries using Zod ([#196](https://github.com/dunay2/dvt/issues/196)) ([f08acf6](https://github.com/dunay2/dvt/commit/f08acf639660ecc71c0d8a5075750353e829a97f))
* **contracts:** Complete Issue [#2](https://github.com/dunay2/dvt/issues/2) contract alignment ([#65](https://github.com/dunay2/dvt/issues/65)) ([e6eb2a0](https://github.com/dunay2/dvt/commit/e6eb2a0ea8b528db0d8aa707b2177c537d69a0b6))
* **contracts:** Promote core exports and authorization error ([a756222](https://github.com/dunay2/dvt/commit/a756222ba185b60ef02aa834ca914a032e809b43))
* **contracts:** reapply PR [#234](https://github.com/dunay2/dvt/issues/234) changes on top of main ([#236](https://github.com/dunay2/dvt/issues/236)) ([8486f36](https://github.com/dunay2/dvt/commit/8486f36f9eade484cf38584ebcebf6ed72bd797b))
* **contracts:** Validate executable TypeScript examples ([#251](https://github.com/dunay2/dvt/issues/251)) ([62f1eb1](https://github.com/dunay2/dvt/commit/62f1eb1ecbc77c0fb96c9f795ec99dc93c0dcc23))
* **ddd-cqrs:** DDD/CQRS package skeletons and docs updates ([#284](https://github.com/dunay2/dvt/issues/284)) ([5229c04](https://github.com/dunay2/dvt/commit/5229c043c4689adfd3070ff383d762eb97caf3a3))
* **docs:** Normalize Decision node properties in English ([#215](https://github.com/dunay2/dvt/issues/215)) ([6d65f82](https://github.com/dunay2/dvt/commit/6d65f8239df82050d207f9fafad642210c48774c))
* **engine:** Activate workflows with v2 run events and transactional bootstrap ([#274](https://github.com/dunay2/dvt/issues/274)) ([c914d55](https://github.com/dunay2/dvt/commit/c914d55c0c83518799c5e8a7de0c97e9376aa97a))
* **engine:** Add provider selection and authorization error support ([38a2df2](https://github.com/dunay2/dvt/commit/38a2df255bd454ed03fbc354d1a4a99b725a42ee))
* **engine:** Enforce determinism linting for Temporal workflows ([#195](https://github.com/dunay2/dvt/issues/195)) ([f086ab0](https://github.com/dunay2/dvt/commit/f086ab02d771d5c7e58f68cba3a0869c69f79e80)), closes [#4](https://github.com/dunay2/dvt/issues/4)
* **engine:** Promote dependsOn to shared execution plan contract ([#241](https://github.com/dunay2/dvt/issues/241)) ([7d259ae](https://github.com/dunay2/dvt/commit/7d259ae0494c2d23ac3d0f3d1fa1db1d0fc745f3))
* **engine:** robust runtime validation adapter with strict error mapping ([5b11d30](https://github.com/dunay2/dvt/commit/5b11d3069fafd8c51720d609bf7dfd450185a316))
* Promote AuthorizationError and provider selection core exports ([39585cb](https://github.com/dunay2/dvt/commit/39585cbef4598e17e587a11b65b6adf60e394cc3))
* **state-store:** Implement issue [#6](https://github.com/dunay2/dvt/issues/6) postgres adapter foundation ([#202](https://github.com/dunay2/dvt/issues/202)) ([b112354](https://github.com/dunay2/dvt/commit/b1123545e9ef0e1e669d64519ea6a1c916553a6a))
* **temporal:** deterministic continue-as-new policy for [#15](https://github.com/dunay2/dvt/issues/15) (slice 3) ([#242](https://github.com/dunay2/dvt/issues/242)) ([084fe78](https://github.com/dunay2/dvt/commit/084fe78694ddac73c0e84ffb37993e114c1d22e9))
* **temporal:** deterministic DAG-layer scheduler slice for [#15](https://github.com/dunay2/dvt/issues/15) ([#240](https://github.com/dunay2/dvt/issues/240)) ([941670a](https://github.com/dunay2/dvt/commit/941670a944047ab9a29681b2cef433fa6c93d0d7))

### Bug Fixes

* **ci:** Ensure contracts package is built before engine tests ([#273](https://github.com/dunay2/dvt/issues/273)) ([4851e1b](https://github.com/dunay2/dvt/commit/4851e1bf05a4e085b52e748f3abbe901ef4d0271))
* **ci:** Ensure contracts package is built before engine tests ([#281](https://github.com/dunay2/dvt/issues/281)) ([9cd8e70](https://github.com/dunay2/dvt/commit/9cd8e70b2a017e1fbc2166ba3e17d428d56c6a9e))
* **ci:** Use github.rest.pulls.listFiles in PR Quality Gate detect_changes step ([0676d0b](https://github.com/dunay2/dvt/commit/0676d0bc2b10d7a7b0277343480fe126e4823577))
* **contracts:** Add workflows/errors and exports ([90717b0](https://github.com/dunay2/dvt/commit/90717b0c201a8a70e6d506986a000273928b5a22))
* **contracts:** Default message param in ValidationException.fromZodError ([6891a97](https://github.com/dunay2/dvt/commit/6891a9750a943e65c3289c557c0e30e1482a67c5))
* **contracts:** Wire runtime boundary validation in active engine entry points ([#204](https://github.com/dunay2/dvt/issues/204)) ([e47e4f0](https://github.com/dunay2/dvt/commit/e47e4f00481fef2d4949af7b13db48850f61f007))
* **docs:** avoid broken-link false positive in CONTRACT_TEMPLATE.v1.md (issue [#224](https://github.com/dunay2/dvt/issues/224)) ([#246](https://github.com/dunay2/dvt/issues/246)) ([fb11ffc](https://github.com/dunay2/dvt/commit/fb11ffc4cac9e73d087c07248d6b6d7bbdb6dcdb))
* **engine:** Add resilience hardening for WorkflowEngine ([#206](https://github.com/dunay2/dvt/issues/206)) ([ec0261a](https://github.com/dunay2/dvt/commit/ec0261af4b96a283b0bc9c3d396b88862231f73d))
* **engine:** Add timeouts and reduce signal complexity on runtime boundaries ([#205](https://github.com/dunay2/dvt/issues/205)) ([6b3493d](https://github.com/dunay2/dvt/commit/6b3493dd7afab6f951b1c00cbd946ed849b9f740))
* **engine:** Enforce ESLint import order and type grouping in validatingAdapter.test.ts ([c7ce279](https://github.com/dunay2/dvt/commit/c7ce279a7d58633da1a6d2dd929f97cded61ebc0))
* **engine:** Inline AuthorizationError to avoid contracts entry resolution ([8c00a4d](https://github.com/dunay2/dvt/commit/8c00a4db8eed4f4973821f1f708757fce7ac475d))
* **engine:** Remove process.env defaults from provider selection ([#197](https://github.com/dunay2/dvt/issues/197)) ([c5d521a](https://github.com/dunay2/dvt/commit/c5d521a75a937bccd5eadfaa302107000b8ec8c5))
* **engine:** Robust default provider selection and reduce complexity ([#200](https://github.com/dunay2/dvt/issues/200)) ([4ddf2cc](https://github.com/dunay2/dvt/commit/4ddf2ccb5f1005ffdf8133b19f2ed7a8a0edcf16))
* Resolve engine contracts path mapping to dist declarations ([#116](https://github.com/dunay2/dvt/issues/116)) ([ca59788](https://github.com/dunay2/dvt/commit/ca597886f1ed10246c0608075baeb8f1fe36fa2e))
* **state-store:** Add migration 002 for claimed_at/index parity (2026-02-19 22:49 UTC) ([#259](https://github.com/dunay2/dvt/issues/259)) ([52f6b3b](https://github.com/dunay2/dvt/commit/52f6b3b814c91e0112261772009cdac1d87c0e8c))
* **temporal:** Align logical and engine attempt semantics ([#238](https://github.com/dunay2/dvt/issues/238)) ([65d5950](https://github.com/dunay2/dvt/commit/65d59508388aed43e8e40eba085fb06acfca6440))
* **temporal:** Require explicit env injection for config loader ([#198](https://github.com/dunay2/dvt/issues/198)) ([567a835](https://github.com/dunay2/dvt/commit/567a835568c3866557f3d765a1f536ed7d5185bc))
* **temporal:** Run existing tests for integration job ([2e16418](https://github.com/dunay2/dvt/commit/2e1641800b0633c689533d20f46df48789db937f))
* **validation:** make formatZodPath robust for PropertyKey[] paths ([54bfeda](https://github.com/dunay2/dvt/commit/54bfeda334cc1f1f2f0250d1acc47ffbc11938d2))
