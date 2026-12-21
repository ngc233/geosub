// Minimal monthly USD markup for rollback probe and PostgreSQL regression tests.
export const us = {
  product: 'sample', plan: 'basic', category: 'ai', cycle: 'monthly',
  country: 'US', currency: 'USD', amount: '11.00'
};

export function page(path, prices = [us]) {
  const zh = path.startsWith('/zh/');
  const rows = prices.map(({ country, amount }, index) => {
    const usd = Number(amount).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
    const local = (zh ? 'US' : '') + usd.replace(/\.00$/, '') + (zh ? '/月' : '/mo');
    if (index >= 9) return `<tr data-overflow-country="${country}"><td>${index + 1}</td><td>Country</td><td>${usd}</td><td>${local}</td></tr>`;
    return `<section data-gs-disclosure="true"><button><span class="gs-plan-row" data-country="${country}">
      <small class="gs-plan-mobile-local">${local}<!-- --> · tax</small>
      <span class="gs-plan-row-price"><span data-gs-price="true"><span aria-hidden="true">${usd}</span></span></span>
      <span class="gs-plan-desktop-local">${local}</span>
    </span></button></section>`;
  });
  const count = zh ? `每月 · ${rows.length} 个地区` : `/mo · ${rows.length} region${rows.length === 1 ? '' : 's'}`;
  return `<link rel="canonical" href="https://geosub.org${path}"/><main>
    <div class="gs-plan-title-block"><h1>Sample</h1><p>App Store · ${count}<!-- --> · date</p></div>
    <section class="gs-plan-regions" aria-labelledby="plan-regions-title">${rows.join('')}</section></main>`;
}
