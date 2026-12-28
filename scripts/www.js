// 웹앱 파일을 APK에 넣을 www 폴더로 복사한다. 코드는 웹과 앱이 같은 것을 쓴다.
import { cpSync, rmSync } from 'node:fs';
rmSync('www', { recursive: true, force: true });
for (const f of ['index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'css', 'js']) cpSync(f, `www/${f}`, { recursive: true });
