{{ config(materialized='view') }}

select
    order_id,
    customer_id,
    cast(amount as numeric(18, 2)) as amount,
    lower(trim(status)) as status,
    cast(updated_at as timestamp) as updated_at
from [[orders]]
