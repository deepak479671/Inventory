import { ArrowDownWideNarrow, ArrowUpNarrowWide, Search, X } from 'lucide-react';

/**
 * Shared toolbar for list pages: search, filter dropdowns, sort field + direction, clear and a result summary.
 * filters: [{ label, value, onChange, options: [[value, label], ...] }]
 * sort:    { options: [{ id, label, dir }], value, dir, onChange(id), onDir() }
 */
export default function Controls({ search, filters = [], extra, sort, dirty, onClear, summary }) {
  return (
    <div className="controls">
      <div className="search"><Search size={16} />
        <input placeholder={search.placeholder} value={search.value} onChange={(e) => search.onChange(e.target.value)} />
        {search.value && <button type="button" className="icon-btn" aria-label="Clear search" onClick={() => search.onChange('')}><X size={14} /></button>}
      </div>
      <div className="filters">
        {filters.map((f) => (
          <label className="filter" key={f.label}><span>{f.label}</span>
            <select value={f.value} onChange={(e) => f.onChange(e.target.value)}>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>))}
        {extra}
        <div className="filter sort"><span>Sort by</span>
          <div className="row nowrap">
            <select aria-label="Sort by" value={sort.value} onChange={(e) => sort.onChange(e.target.value)}>{sort.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
            <button type="button" className="icon-btn dir" aria-label={sort.dir === 'asc' ? 'Ascending order' : 'Descending order'} title={sort.dir === 'asc' ? 'Ascending (click to reverse)' : 'Descending (click to reverse)'} onClick={sort.onDir}>
              {sort.dir === 'asc' ? <ArrowUpNarrowWide size={18} /> : <ArrowDownWideNarrow size={18} />}</button>
          </div>
        </div>
      </div>
      <div className="controls-foot"><small className="muted">{summary}</small>{dirty && <button type="button" className="linkbtn" onClick={onClear}>Clear filters</button>}</div>
    </div>
  );
}
