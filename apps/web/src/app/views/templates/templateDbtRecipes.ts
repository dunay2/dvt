/** Define the discovery paths, inputs and dependency hints for the PostgreSQL dbt project. */
import { defineRecipe, type ExecutionTemplateDefinition } from './templateCatalog';
import { field } from './templateParameters';
import dbtProject from './library/dbt/dbt_project.yml?raw';
import salesOrders from './library/dbt/sales_orders.csv?raw';
import customerDirectory from './library/dbt/customer_directory.csv?raw';
import salesSources from './library/dbt/sales_sources.yml?raw';
import stgOrders from './library/dbt/stg_orders.sql?raw';
import orderAmount from './library/dbt/order_amount.sql?raw';
import orderValues from './library/dbt/order_values.sql?raw';
import customerSales from './library/dbt/customer_sales.sql?raw';
import ordersIncremental from './library/dbt/orders_incremental.sql?raw';
import ordersHistory from './library/dbt/orders_history.yml?raw';
import nonNegative from './library/dbt/non_negative.sql?raw';
import invalidOrders from './library/dbt/invalid_orders.sql?raw';
import salesQuality from './library/dbt/sales_quality.yml?raw';
import orderDocs from './library/dbt/order_docs.md.jinja?raw';
import testStgOrders from './library/dbt/test_stg_orders.yml?raw';
import salesReview from './library/dbt/sales_review.sql?raw';
import orderControls from './library/dbt/order_controls.sql?raw';

type Resource = Pick<ExecutionTemplateDefinition, 'labels' | 'descriptions'> & {
  directory: NonNullable<ExecutionTemplateDefinition['directory']>;
  parameters?: ExecutionTemplateDefinition['parameters'];
};

function resource(file: string, templateSource: string, metadata: Resource) {
  if (!/^[a-z][a-z0-9_]*\.(sql|yml|md|csv)$/.test(file))
    throw new Error('Invalid dbt resource file');
  const split = file.lastIndexOf('.');
  const id = file.slice(0, split);
  const project = metadata.directory === '.';
  const fileFields = project
    ? []
    : [
        field(
          'resourceName',
          'identifier',
          id,
          ['File stem', 'Nombre sin extensión'],
          [
            'Update dependent references when renaming.',
            'Si cambias el nombre, actualiza sus referencias.',
          ]
        ),
      ];
  return defineRecipe({
    ...metadata,
    id,
    templateSource,
    category: 'dbt',
    referenceStyle: 'dbt',
    provider: 'dbt · PostgreSQL',
    suffix: file.slice(split),
    ...(!project && { fileNameField: 'resourceName' }),
    parameters: [...fileFields, ...(metadata.parameters ?? [])],
  });
}

const modelName = field('modelName', 'identifier', 'stg_orders', ['Model', 'Modelo']);
const orders = field('orders', 'dbtRelation', "{{ ref('stg_orders') }}", ['Orders', 'Pedidos']);
const logicalSource = field('orders', 'dbtRelation', "{{ source('landing', 'orders') }}", [
  'Order source',
  'Fuente de pedidos',
]);

export const dbtRecipes = [
  resource('dbt_project.yml', dbtProject, {
    directory: '.',
    labels: ['Project configuration', 'Configuración de proyecto'],
    descriptions: [
      'Start with dbt_project.yml. Set up the PostgreSQL profile outside Git.',
      'Empieza por dbt_project.yml. Configura el perfil de PostgreSQL fuera de Git.',
    ],
    parameters: [
      field('projectName', 'identifier', 'raven_sales', ['Project', 'Proyecto']),
      field('profileName', 'identifier', 'default', ['Profile', 'Perfil']),
    ],
  }),
  resource('sales_orders.csv', salesOrders, {
    directory: 'seeds',
    labels: ['Orders CSV seed', 'Seed CSV de pedidos'],
    descriptions: [
      'Load with dbt seed before building. The historical dates trigger a freshness error.',
      'Ejecuta dbt seed antes de compilar. Las fechas históricas producen un error de frescura.',
    ],
  }),
  resource('customer_directory.csv', customerDirectory, {
    directory: 'seeds',
    labels: ['Customers CSV seed', 'Seed CSV de clientes'],
    descriptions: [
      'Load with sales_orders before running the models.',
      'Carga junto con sales_orders antes de ejecutar los modelos.',
    ],
  }),
  resource('sales_sources.yml', salesSources, {
    directory: 'models',
    labels: ['Source mapping and freshness', 'Fuente y frescura'],
    descriptions: [
      'Map landing.orders to the sales_orders seed in the target schema.',
      'Asocia landing.orders con la tabla sales_orders en el esquema de destino.',
    ],
    parameters: [
      field('sourceName', 'identifier', 'landing', ['Source', 'Fuente']),
      field('tableName', 'identifier', 'orders', ['Logical table', 'Tabla lógica']),
      field('physicalTable', 'identifier', 'sales_orders', ['Physical table', 'Tabla física']),
    ],
  }),
  resource('stg_orders.sql', stgOrders, {
    directory: 'models',
    labels: ['Staging view', 'Vista de preparación'],
    descriptions: [
      'Normalize order status and amounts from the logical source.',
      'Normaliza los estados e importes de los pedidos de la fuente lógica.',
    ],
    parameters: [logicalSource],
  }),
  resource('order_amount.sql', orderAmount, {
    directory: 'macros',
    labels: ['Net amount macro', 'Macro de importe neto'],
    descriptions: [
      'Reuse the payment and refund rule in order_values and orders_incremental.',
      'Reutiliza la regla de cobros y devoluciones en order_values y orders_incremental.',
    ],
  }),
  resource('order_values.sql', orderValues, {
    directory: 'models',
    labels: ['Ephemeral orders', 'Pedidos efímeros'],
    descriptions: [
      'Use order_amount on stg_orders without publishing an intermediate table.',
      'Aplica order_amount sobre stg_orders sin publicar una tabla intermedia.',
    ],
    parameters: [orders],
  }),
  resource('customer_sales.sql', customerSales, {
    directory: 'models',
    labels: ['Sales table with Jinja', 'Tabla de ventas con Jinja'],
    descriptions: [
      'Join customers and orders. Change include_refunds to compare totals.',
      'Cruza clientes y pedidos. Cambia include_refunds para comparar totales.',
    ],
    parameters: [
      field('customers', 'dbtRelation', "{{ ref('customer_directory') }}", [
        'Customers',
        'Clientes',
      ]),
      field('orders', 'dbtRelation', "{{ ref('order_values') }}", ['Order values', 'Importes']),
    ],
  }),
  resource('orders_incremental.sql', ordersIncremental, {
    directory: 'models',
    labels: ['Incremental orders', 'Pedidos incrementales'],
    descriptions: [
      'Reuse order_amount. Changes must advance updated_at past the last load.',
      'Reutiliza order_amount. Los cambios deben llevar updated_at al menos hasta la última marca de carga.',
    ],
    parameters: [orders],
  }),
  resource('orders_history.yml', ordersHistory, {
    directory: 'snapshots',
    labels: ['Order history snapshot', 'Histórico de pedidos'],
    descriptions: [
      'Track changes to stg_orders by order_id and updated_at.',
      'Registra los cambios de stg_orders por order_id y updated_at.',
    ],
    parameters: [modelName],
  }),
  resource('non_negative.sql', nonNegative, {
    directory: 'tests/generic',
    labels: ['Generic amount test', 'Prueba genérica de importes'],
    descriptions: [
      'Declare non_negative for use in sales_quality.yml.',
      'Define non_negative para utilizarla en sales_quality.yml.',
    ],
  }),
  resource('invalid_orders.sql', invalidOrders, {
    directory: 'tests',
    labels: ['Singular status test', 'Prueba singular de estados'],
    descriptions: [
      'Return orders with missing or unknown states.',
      'Devuelve los pedidos con estados ausentes o desconocidos.',
    ],
    parameters: [orders],
  }),
  resource('sales_quality.yml', salesQuality, {
    directory: 'models',
    labels: ['Column documentation and tests', 'Documentación y pruebas de columnas'],
    descriptions: [
      'Use order_docs, non_negative and customer_directory to describe and check stg_orders.',
      'Usa order_docs, non_negative y customer_directory para describir y comprobar stg_orders.',
    ],
    parameters: [modelName],
  }),
  resource('order_docs.md', orderDocs, {
    directory: 'models',
    labels: ['Documentation block', 'Bloque de documentación'],
    descriptions: [
      'Reference this block from sales_quality.yml.',
      'Referencia este bloque desde sales_quality.yml.',
    ],
    parameters: [
      field('blockName', 'identifier', 'order_lifecycle', ['Block name', 'Nombre del bloque']),
    ],
  }),
  resource('test_stg_orders.yml', testStgOrders, {
    directory: 'models',
    labels: ['Unit test for staging', 'Prueba unitaria de preparación'],
    descriptions: [
      'Check normalization with one simulated landing.orders row.',
      'Comprueba la normalización con una fila simulada de landing.orders.',
    ],
    parameters: [modelName],
  }),
  resource('sales_review.sql', salesReview, {
    directory: 'analyses',
    labels: ['Sales ranking analysis', 'Análisis de ventas por posición'],
    descriptions: [
      'Compile the ranking of customer_sales without publishing a relation.',
      'Compila la clasificación de customer_sales sin publicar una relación.',
    ],
    parameters: [field('sales', 'dbtRelation', "{{ ref('customer_sales') }}", ['Sales', 'Ventas'])],
  }),
  resource('order_controls.sql', orderControls, {
    directory: 'models',
    labels: ['PostgreSQL model hooks', 'Hooks de modelo PostgreSQL'],
    descriptions: [
      'Limit lock waits and refresh table statistics after loading.',
      'Limita la espera de bloqueos y actualiza las estadísticas tras la carga.',
    ],
    parameters: [orders],
  }),
];
