const fs = require('fs');

const files = [
  'src/api/incidents.ts',
  'src/api/poles.ts',
  'src/components/IncidentDetail.tsx',
  'src/components/IncidentList.tsx',
  'src/components/IncidentRow.tsx',
  'src/components/IncidentSummary.tsx',
  'src/components/MapView.tsx',
  'src/pages/Console.tsx',
  'src/types/api.ts'
];

for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  content = content.replace(/import {([^}]+)} from '(\.\.\/types\/api|\.\.\/\.\.\/\.\.\/backend\/src\/db\/schema-types)';/g, "import type {$1} from '$2';");
  fs.writeFileSync(file, content);
}
