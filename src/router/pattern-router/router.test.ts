import { UnsupportedPathError } from '../../router'
import { runTest } from '../common.case.test'
import { RegExpRouter } from '../reg-exp-router'
import { TrieRouter } from '../trie-router'
import { PatternRouter } from './router'

describe('Pattern', () => {
  runTest({
    skip: [
      {
        reason: 'UnsupportedPath',
        tests: [
          'Duplicate param name > self',
          'Duplicate param name > self with trailing static',
          'Duplicate param name > self three times',
        ],
      },
    ],
    newRouter: () => new PatternRouter(),
  })

  describe('Duplicate param name', () => {
    it('self', () => {
      const router = new PatternRouter<string>()
      expect(() => {
        router.add('GET', '/:id/:id', 'foo')
      }).toThrowError(UnsupportedPathError)
    })

    it('Should have the route as the error message', () => {
      const router = new PatternRouter<string>()
      expect(() => router.add('GET', '/:id/:id', 'foo')).toThrowError(
        new UnsupportedPathError('/:id/:id')
      )
    })
  })
})

describe('A regex parameter that starts with ^', () => {
  it.each(['/:x{^[0-9]+$}', '/:x{^[0-9]+}', '/u/:x{^[0-9]+}/y'])(
    'Should throw UnsupportedPathError for %s',
    (route) => {
      const router = new PatternRouter<string>()
      expect(() => router.add('GET', route, 'handler')).toThrowError(
        new UnsupportedPathError(route)
      )
    }
  )

  it('Should accept a regex parameter that ends with $', () => {
    const router = new PatternRouter<string>()
    router.add('GET', '/:x{[0-9]+$}', 'handler')
    const [res] = router.match('GET', '/123')
    expect(res.length).toBe(1)
  })
})

describe('A regex parameter that has a backreference or a named group', () => {
  it.each([
    '/:x{(a)\\1}',
    '/u/:x{(a)(b)\\2}/y',
    '/:x{(?<n>a)\\k<n>}',
    '/:x{(?<n>[0-9]+)}',
    '/:x{[(?<]+}',
    '/:x{[\\1a]+}',
  ])('Should throw UnsupportedPathError for %s', (route) => {
    const router = new PatternRouter<string>()
    expect(() => router.add('GET', route, 'handler')).toThrowError(new UnsupportedPathError(route))
  })

  it.each([
    ['/:x{\\\\1}', '/\\1'],
    ['/:x{\\(?<a}', '/(<a'],
    ['/:x{(?<=a)b|a}', '/a'],
    ['/:x{(?<!a)b}', '/b'],
  ])('Should accept %s', (route, path) => {
    const router = new PatternRouter<string>()
    router.add('GET', route, 'handler')
    const [res] = router.match('GET', path)
    expect(res.length).toBe(1)
  })
})

describe('Consecutive slashes', () => {
  it.each([
    ['//foo', '//foo', true, {}],
    ['//foo', '/foo', false, {}],
    ['//foo', '///foo', false, {}],
    ['///foo', '///foo', true, {}],
    ['///foo', '//foo', false, {}],
    ['///foo', '/foo', false, {}],
    ['/a//b', '/a//b', true, {}],
    ['/a//b', '/a/b', false, {}],
    ['/y//:id', '/y//123', true, { id: '123' }],
    ['/y//:id', '/y/123', false, {}],
    ['/y//:id', '/y//', false, {}],
    ['/w//*', '/w/', true, {}],
    ['/w//*', '/w//', true, {}],
    ['/w//*', '/w//foo', true, {}],
    ['/w//*', '/w', false, {}],
    ['/w//*', '/w/foo', false, {}],
    ['/s//', '/s//', true, {}],
    ['/s//', '/s/', false, {}],
    ['/s//', '/s', false, {}],
    ['/foo/', '/foo/', true, {}],
    ['/foo/', '/foo', false, {}],
    ['/foo/', '/foo//', false, {}],
    ['//', '//', true, {}],
    ['//', '/', false, {}],
    ['//', '///', false, {}],
    ['///', '///', true, {}],
    ['//*', '/', true, {}],
    ['//*', '//', true, {}],
    ['//*', '//foo', true, {}],
    ['//*', '/foo', false, {}],
    ['/opt/:p?', '/opt', true, {}],
    ['/opt/:p?', '/opt/', false, {}],
    ['/opt/:p?', '/opt/123', true, { p: '123' }],
    ['/opt/:p?', '/opt//123', false, {}],
    ['/:id{[0-9]+}//foo', '/123//foo', true, { id: '123' }],
    ['/:id{[0-9]+}//foo', '/123/foo', false, {}],
  ])('route %s against %s should match=%s', (route, path, expected, params) => {
    const router = new PatternRouter<string>()
    router.add('GET', route, 'handler')
    const [res] = router.match('GET', path)
    if (expected) {
      expect(res.length).toBe(1)
      expect(res[0][1]).toEqual(params)
    } else {
      expect(res.length).toBe(0)
    }
  })

  it('matches RegExpRouter and TrieRouter parity across consecutive-slash routes', () => {
    const routes = [
      '//foo',
      '/a//b',
      '/y//:id',
      '/w//*',
      '/s//',
      '/foo/',
      '///foo',
      '/opt/:p?',
      '//',
      '///',
      '//*',
    ]
    const paths = [
      '/',
      '//',
      '///',
      '/foo',
      '//foo',
      '///foo',
      '/foo/',
      '/foo//',
      '/a/b',
      '/a//b',
      '/y/1',
      '/y//1',
      '/y//',
      '/w',
      '/w/',
      '/w/x',
      '/w//',
      '/w//x',
      '/s',
      '/s/',
      '/s//',
      '/opt',
      '/opt/',
      '/opt/1',
      '/opt//1',
    ]

    for (const route of routes) {
      const pattern = new PatternRouter<string>()
      const regExp = new RegExpRouter<string>()
      const trie = new TrieRouter<string>()
      pattern.add('GET', route, 'handler')
      regExp.add('GET', route, 'handler')
      trie.add('GET', route, 'handler')

      for (const path of paths) {
        const patternMatched = pattern.match('GET', path)[0].length > 0
        const regExpMatched = regExp.match('GET', path)[0].length > 0
        const trieMatched = trie.match('GET', path)[0].length > 0
        expect(patternMatched, `route=${route} path=${path} vs RegExpRouter`).toBe(regExpMatched)
        expect(patternMatched, `route=${route} path=${path} vs TrieRouter`).toBe(trieMatched)
      }
    }
  })
})
