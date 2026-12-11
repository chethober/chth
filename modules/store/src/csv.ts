export interface StoreCsvRow {
  catalog_item_id: string;
  variant_id?: string;
  sku: string;
  name: string;
  title_fa?: string;
  price: number;
  stock_qty: number;
  price_on_request: boolean;
}

function escapeCsvCell(v: unknown): string {
  const s = String(v ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportStoreCsv(rows: StoreCsvRow[]): string {
  const header = ['catalog_item_id', 'variant_id', 'sku', 'name', 'title_fa', 'price', 'stock_qty', 'price_on_request'].join(',');
  const lines = rows.map((r) =>
    [
      escapeCsvCell(r.catalog_item_id),
      escapeCsvCell(r.variant_id || ''),
      escapeCsvCell(r.sku),
      escapeCsvCell(r.name),
      escapeCsvCell(r.title_fa || ''),
      escapeCsvCell(r.price),
      escapeCsvCell(r.stock_qty),
      escapeCsvCell(r.price_on_request ? '1' : '0'),
    ].join(','),
  );
  return `\uFEFF${header}\n${lines.join('\n')}\n`;
}

function splitCsvLines(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

export function parseStoreCsv(csvText: string): StoreCsvRow[] {
  const grid = splitCsvLines(csvText);
  if (grid.length < 2) return [];
  const headers = grid[0]!.map((h) => h.trim().toLowerCase());
  const idx = (name: string) => headers.indexOf(name);

  const out: StoreCsvRow[] = [];
  for (const r of grid.slice(1)) {
    const itemId = String(r[idx('catalog_item_id')] || '').trim();
    const variantId = idx('variant_id') >= 0 ? String(r[idx('variant_id')] || '').trim() : '';
    const sku = idx('sku') >= 0 ? String(r[idx('sku')] || '').trim() : '';
    if (!itemId && !variantId && !sku) continue;
    const rawPrice = Number(r[idx('price')] ?? r[idx('base_price')] ?? 0);
    const rawStock = Number(r[idx('stock_qty')] ?? 0);
    const rawPor = idx('price_on_request') >= 0 ? String(r[idx('price_on_request')] || '').trim().toLowerCase() : '0';
    out.push({
      catalog_item_id: itemId,
      ...(variantId ? { variant_id: variantId } : {}),
      sku,
      name: idx('name') >= 0 ? String(r[idx('name')] || '').trim() : '',
      ...(idx('title_fa') >= 0 ? { title_fa: String(r[idx('title_fa')] || '').trim() } : {}),
      price: Number.isFinite(rawPrice) ? Math.max(0, rawPrice) : 0,
      stock_qty: Number.isFinite(rawStock) ? Math.max(0, Math.round(rawStock)) : 0,
      price_on_request: rawPor === '1' || rawPor === 'true' || rawPor === 'yes',
    });
  }
  return out;
}
