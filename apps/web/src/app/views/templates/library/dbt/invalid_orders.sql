select order_id, status
from [[orders]]
where status is null or status not in ('paid', 'pending', 'refunded')
