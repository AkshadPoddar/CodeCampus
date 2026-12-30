import { createElement, useEffect, useState } from 'react';

// Render an ordinary loading state until the module resolves. A Suspense retry
// can defer the commit (and consequently the component's effects) after a fast import.
export function deferredComponent(load, Loading, exportName = 'default') {
  return function DeferredComponent(props) {
    const [page, setPage] = useState(null);
    useEffect(() => {
      let active = true;
      load().then((module) => {
        if (active) setPage({ Component: module[exportName] });
      }, () => {
        if (active) setPage({ failed: true });
      });
      return () => { active = false; };
    }, []);
    if (page?.failed) throw new Error('Page could not load.');
    if (!page) return createElement(Loading);
    return createElement(page.Component, props);
  };
}
