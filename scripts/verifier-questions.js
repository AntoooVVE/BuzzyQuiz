// npm run verifier : contrôle data/questions.json après une modification.
import { loadContent } from '../server/content.js';

try {
  const { content, problems } = loadContent();
  for (const [k, list] of Object.entries(content)) console.log(`${k.padEnd(12)} ${list.length} éléments`);
  problems.forEach((p) => console.error(`À corriger : ${p}`));
  console.log(problems.length ? `\n${problems.length} élément(s) à corriger.` : '\nTout est bon.');
  process.exitCode = problems.length ? 1 : 0;
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
