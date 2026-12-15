import de from '../../assets/i18n/de.json';
import en from '../../assets/i18n/en.json';

type Tree = { [key: string]: string | Tree };

/** `{ a: { b: 'x' } }` becomes `{ 'a.b': 'x' }`. */
function flatten(tree: Tree, prefix = ''): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((result, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === 'string' ? { ...result, [path]: value } : { ...result, ...flatten(value, path) };
  }, {});
}

const placeholders = (text: string) => [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map((match) => match[1] as string).sort();

describe('translation files (docs/adr/0012-i18n.md)', () => {
  const english = flatten(en);
  const german = flatten(de);

  it('define the same keys in German and English', () => {
    const only = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).filter((key) => !(key in b));
    expect(only(english, german)).toEqual([]);
    expect(only(german, english)).toEqual([]);
  });

  it('have no empty texts', () => {
    for (const [key, text] of [...Object.entries(english), ...Object.entries(german)]) {
      expect(text.trim().length, key).toBeGreaterThan(0);
    }
  });

  it('use the same placeholders in both languages', () => {
    for (const key of Object.keys(english))
      expect(placeholders(german[key] ?? ''), key).toEqual(placeholders(english[key] ?? ''));
  });

  it('actually translate (a text identical in both languages is allowed only for names)', () => {
    const identical = Object.keys(english).filter((key) => english[key] === german[key]);
    expect(identical.sort()).toEqual(['app.name', 'home.title', 'language.de', 'language.en']);
  });
});
