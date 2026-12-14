select
    customer_id,
    customer_name,
    total,
    dense_rank() over (order by total desc) as position
from [[sales]]
order by total desc, customer_id
