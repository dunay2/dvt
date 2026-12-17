{{ config(
    materialized='table',
    pre_hook="set local lock_timeout = '5s'",
    post_hook="analyze {{ this }}"
) }}

select
    customer_id,
    count(*) as order_count,
    max(updated_at) as last_order_change
from [[orders]]
group by customer_id
