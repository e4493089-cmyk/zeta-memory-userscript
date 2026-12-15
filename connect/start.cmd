@echo off
setlocal
pushd "%~dp0" || exit /b 1
node -e "if(+process.versions.node.split('.')[0]<24)process.exit(1)" || goto fail
if exist sdk\packages\local\dist\index.js if exist sdk\.zb-built goto launch
if not exist sdk\.git (
  git clone --no-checkout https://github.com/openai/sign-in-with-chatgpt-devkit.git sdk || goto fail
)
pushd sdk || goto fail
git checkout --detach 0a36fefeb913055c8c7a1a29b63d82b96b2e841a || goto fail
node --input-type=commonjs -e "const fs=require('node:fs'); const lock=require('./package-lock.json'); const pkg=require('./packages/local/package.json'); const root={name:'zerobook-local-build',version:'1.0.0',private:true,type:'module',dependencies:pkg.dependencies,devDependencies:{...lock.packages[''].devDependencies,...pkg.devDependencies}}; lock.packages['']=root; for(const [k,v] of Object.entries(lock.packages)) if(k&&(v.link||!k.startsWith('node_modules/'))) delete lock.packages[k]; fs.writeFileSync('package.json',JSON.stringify(root)); fs.writeFileSync('package-lock.json',JSON.stringify(lock));" || goto fail
call npm.cmd ci --no-bin-links --include=dev --ignore-scripts --no-audit --no-fund || goto fail
node node_modules\typescript\bin\tsc -p packages/local/tsconfig.json || goto fail
node scripts/copy-package-notices.mjs packages/local/dist || goto fail
node --input-type=module -e "await import('./packages/local/dist/index.js')" || goto fail
echo ok>.zb-built
popd
:launch
node connect.mjs || goto fail
exit /b 0
:fail
echo Check Node.js 24+, Git, network and the errors above.
pause
exit /b 1
