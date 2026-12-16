// Vercel includes lib/** as files. Ship the ESM imports used by the billing routes as JS.
import { readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';

for (const name of ['monthlyBilling', 'brazilCalendarDate', 'server/monthlyCheckout', 'payments/resolve-shop-split']) {
  const path = 'lib/' + name;
  const result = ts.transpileModule(readFileSync(path + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  writeFileSync(path + '.js', result.outputText);
}
