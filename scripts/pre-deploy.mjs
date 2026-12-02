import { spawnSync } from 'node:child_process';

console.log('🚀 [Pre-Deploy Check] Iniciando validação do Business Doctte...\n');

function runStep(name, command, args) {
  console.log(`➡️  Executando: ${name}...`);
  const result = spawnSync(command, args, { stdio: 'inherit', shell: true });
  if (result.status !== 0) {
    console.error(`\n❌ Falha na etapa: ${name}`);
    process.exit(result.status || 1);
  }
  console.log(`✅ ${name} concluído com sucesso.\n`);
}

// 1. ESLint (Qualidade de Código)
runStep('Lint (ESLint)', 'npm', ['run', 'lint']);

// 2. Testes Unitários
runStep('Testes Unitários (node:test)', 'npm', ['run', 'test:unit']);

// 3. Build de Produção
runStep('Build de Produção (Vite)', 'npm', ['run', 'build']);

console.log('🎉 [Pre-Deploy Check] Todos os testes e compilação de produção passaram com sucesso!');
