{{ config(materialized='ephemeral') }}

select
    order_id,
    customer_id,
    status,
    {{ order_amount('amount', 'status') }} as net_amount
from [[orders]]
