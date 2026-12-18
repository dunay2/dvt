{{ config(materialized='incremental', unique_key='order_id', incremental_strategy='delete+insert') }}

select
    order_id,
    customer_id,
    {{ order_amount('amount', 'status') }} as net_amount,
    updated_at
from [[orders]]
{% if is_incremental() %}
where updated_at >= (select coalesce(max(updated_at), timestamp '1900-01-01') from {{ this }})
{% endif %}
