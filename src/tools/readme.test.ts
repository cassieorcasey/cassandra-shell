import { expect, test } from 'vitest';
import { projects } from './projects';
import { absolutize } from './readme';

const lk = projects.find((p) => p.id === 'localkey')!;

test('relative README links open the file on GitHub', () => {
  expect(absolutize('docs/USAGE.md', lk, 'link')).toBe('https://github.com/csndrav/localkey/blob/main/docs/USAGE.md');
  expect(absolutize('./LICENSE', lk, 'link')).toBe('https://github.com/csndrav/localkey/blob/main/LICENSE');
  expect(absolutize('/docs/SPEC.md', lk, 'link')).toBe('https://github.com/csndrav/localkey/blob/main/docs/SPEC.md');
});

test('relative README images load from raw GitHub', () => {
  expect(absolutize('img/a.png', lk, 'image')).toBe('https://raw.githubusercontent.com/csndrav/localkey/main/img/a.png');
});

test('absolute links, mail and in-page anchors stay as they are', () => {
  expect(absolutize('https://pyodide.org', lk, 'link')).toBe('https://pyodide.org');
  expect(absolutize('mailto:a@b.example', lk, 'link')).toBe('mailto:a@b.example');
  expect(absolutize('#install', lk, 'link')).toBe('#install');
});
