import { describe, expect, it } from 'vitest';
import { CORE_FILES, CORE_URL, KEYS, MAX_INPUT, MESSAGES, deleteBack, insertKey, insertText, parseAngle, toInput, fullInput, smartParen } from './calculator';

describe('calculator keypad', () => {
  it('wraps functions and puts the caret inside', () => {
    expect(insertKey('2', 1, 1, 'sin')).toEqual({ text: '2sin()', caret: 5 });
    expect(insertKey('', 0, 0, 'root')).toEqual({ text: 'root(,)', caret: 5 });
    expect(insertKey('', 0, 0, 'frac')).toEqual({ text: '()/()', caret: 1 });
    expect(insertKey('', 0, 0, 'abs')).toEqual({ text: 'abs()', caret: 4 });
    expect(insertKey('2', 1, 1, 'square')).toEqual({ text: '2^(2)', caret: 5 });
    expect(insertKey('2', 1, 1, 'power')).toEqual({ text: '2^()', caret: 3 });
  });
  it('inserts at the caret, not at the end', () => {
    expect(insertKey('12', 1, 1, 'plus')).toEqual({ text: '1+2', caret: 2 });
  });
  it('replaces the selection', () => {
    expect(insertKey('1+2', 0, 3, 'd7')).toEqual({ text: '7', caret: 1 });
  });
  it('refuses to grow past 200 characters', () => {
    const t = '1'.repeat(MAX_INPUT);
    expect(insertKey(t, MAX_INPUT, MAX_INPUT, 'd1')).toEqual({ text: t, caret: MAX_INPUT });
  });
  it('deletes a whole function name with its parenthesis', () => {
    expect(deleteBack('2sin(', 5, 5)).toEqual({ text: '2', caret: 1 });
    expect(deleteBack('stdevp(', 7, 7)).toEqual({ text: '', caret: 0 });
    expect(deleteBack('(', 1, 1)).toEqual({ text: '', caret: 0 });
    expect(deleteBack('12', 2, 2)).toEqual({ text: '1', caret: 1 });
    expect(deleteBack('12', 1, 1)).toEqual({ text: '2', caret: 0 });
    expect(deleteBack('', 0, 0)).toEqual({ text: '', caret: 0 });
  });
  it('deletes an empty function together with its closing part', () => {
    expect(deleteBack('root(,)', 5, 5)).toEqual({ text: '', caret: 0 });
    expect(deleteBack('2+sin()', 6, 6)).toEqual({ text: '2+', caret: 2 });
    expect(deleteBack('(', 1, 1)).toEqual({ text: '', caret: 0 });
    expect(deleteBack('()/()', 1, 1)).toEqual({ text: '', caret: 0 });
    expect(deleteBack('2+()/()', 3, 3)).toEqual({ text: '2+', caret: 2 });
    expect(deleteBack('(1)/(2)', 1, 1)).toEqual({ text: '1)/(2)', caret: 0 });
    expect(deleteBack('sin(30)', 4, 4)).toEqual({ text: '30)', caret: 0 });
  });
  it('deletes the selection', () => {
    expect(deleteBack('1+23', 1, 3)).toEqual({ text: '13', caret: 1 });
  });
  it('inserts free text at the caret within the limit', () => {
    expect(insertText('2+', 2, 2, '0.5')).toEqual({ text: '2+0.5', caret: 5 });
    expect(insertText('1'.repeat(199), 199, 199, '12')).toEqual({ text: '1'.repeat(199), caret: 199 });
  });
  it('turns a shown answer back into input the parser reads the same way', () => {
    expect(toInput('42')).toBe('42');
    expect(toInput('0.5')).toBe('0.5');
    expect(toInput('-3')).toBe('(-3)');
    expect(toInput('1e20')).toBe('(1×10^20)');
    expect(toInput('1e-07')).toBe('(1×10^-7)');
    expect(toInput('1e-7')).toBe('(1×10^-7)');
    expect(toInput('-2.5e-12')).toBe('(-2.5×10^-12)');
  });
  it('turns a full-precision answer into input the parser reads back exactly', () => {
    expect(fullInput(1 / 3)).toBe('0.3333333333333333');
    expect(fullInput(42)).toBe('42');
    expect(fullInput(-0.5)).toBe('(-0.5)');
    expect(fullInput(1e21)).toBe('(1×10^21)');
    expect(fullInput(1e-7)).toBe('(1×10^-7)');
  });
  it('labels every key in Indonesian for screen readers', () => {
    for (const k of Object.values(KEYS)) expect(k.aria.length).toBeGreaterThan(0);
  });
});

describe('smart parenthesis key', () => {
  it('opens a bracket where a value cannot end yet', () => {
    expect(smartParen('', 0)).toBe('lparen');
    expect(smartParen('2×(3+', 5)).toBe('lparen');
    expect(smartParen('sin(', 4)).toBe('lparen');
  });
  it('opens a bracket when nothing is left open (implicit multiplication)', () => {
    expect(smartParen('2', 1)).toBe('lparen');
    expect(smartParen('(1+2)', 5)).toBe('lparen');
  });
  it('closes an open bracket after a value', () => {
    expect(smartParen('2×(3+4', 6)).toBe('rparen');
    expect(smartParen('((1', 3)).toBe('rparen');
    expect(smartParen('sin(30', 6)).toBe('rparen');
    expect(smartParen('(π', 2)).toBe('rparen');
    expect(smartParen('(5!', 3)).toBe('rparen');
    expect(smartParen('(ans', 4)).toBe('rparen');
    expect(smartParen('(2) ', 4)).toBe('lparen');
  });
  it('only counts brackets before the caret', () => {
    expect(smartParen('(1+2)', 2)).toBe('rparen');
  });
});

describe('calculator settings', () => {
  it('reads the saved angle mode', () => {
    expect(parseAngle('rad')).toBe('rad');
    expect(parseAngle('deg')).toBe('deg');
    expect(parseAngle(null)).toBe('deg');
    expect(parseAngle('nonsense')).toBe('deg');
  });
  it('has a message for every error code', () => {
    expect(Object.keys(MESSAGES).sort()).toEqual(['domain', 'no_ans', 'other', 'syntax', 'too_big']);
  });
  it('loads the published Python core', () => {
    expect(CORE_URL).toBe('https://csndrav.github.io/calculator/py/calculator/');
    expect(CORE_FILES).toEqual(['__init__.py', 'parser.py', 'evaluate.py']);
  });
});
