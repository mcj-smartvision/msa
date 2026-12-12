/**
 * @file shared/lib/request-cache.ts
 * @purpose منطق دامنه — memoize یک تابع در یک درخواست سرور
 * @safe-to-edit SAFE
 * @affects زیرساخت مشترک سامانه
 * @depends-on react
 */

import * as React from 'react'

type CacheFn = <T extends (...args: never[]) => unknown>(fn: T) => T

/**
 * In the Next.js server layer "react" points to Next's own React build, which has
 * `cache` (request-scoped memo). The installed @types/react 18 has no type for it,
 * so read it with a cast. If it is missing, run the function without memo.
 */
const reactCache = (React as unknown as { cache?: CacheFn }).cache

export function requestCache<T extends (...args: never[]) => unknown>(fn: T): T {
  return reactCache ? reactCache(fn) : fn
}
