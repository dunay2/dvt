/** Reproduce the relocated #3790 demonstration with the protected test profile.
 * The SQL and schema come from the original project. Only source names accompany the models.
 */
export const inlineDemo: Readonly<Record<string, string>> = {
  'dbt_project.yml': `name: code_inline_demo
version: '1.0.0'
config-version: 2
profile: dvt_live_proof
model-paths: ['models']
`,
  'models/clientes.sql': `select client_id, country
from raw.client
where client_id is not null
`,
  'models/pedidos.sql': `select order_id, client_id, amount
from raw.orders
where amount is not null
 `,
  'models/schema.yml': `version: 2
models:
  - name: clientes
    description: Clientes de raw.client con identificador disponible
    columns:
      - name: client_id
        data_type: text
      - name: country
        data_type: text
  - name: pedidos
    description: Pedidos de raw.orders con importe disponible
    columns:
      - name: order_id
        data_type: text
      - name: client_id
        data_type: text
      - name: amount
        data_type: numeric
  - name: ventas_por_cliente
    description: Relacion de clientes y pedidos para validar codigo y entradas
    columns:
      - name: client_id
        data_type: text
      - name: country
        data_type: text
      - name: order_id
        data_type: text
      - name: amount
        data_type: numeric
`,
  'models/sources/src_public.yml': `version: 2
sources:
  - name: local_postgres_proof_dvt_demo_public
    schema: public
    tables:
      - name: client_orders
      - name: source_1
`,
  'models/sources/src_raw.yml': `version: 2
sources:
  - name: local_postgres_proof_dvt_demo_raw
    schema: raw
    tables:
      - name: client
      - name: order_details
      - name: orders
`,
  'models/ventas_por_cliente.sql': `select
  c.client_id,
  c.country,
  p.order_id,
  p.amount
from {{ ref('clientes') }} as c
inner join {{ ref('pedidos') }} as p
  on p.client_id = c.client_id
where p.amount > 0

-- Owned compilation-reuse revision check
`,
};
