export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="page">
      <header className="page-header">
        <div><p className="eyebrow">Inkrp</p><h1>{title}</h1></div>
      </header>
      <div className="empty-state">This section is ready for the next development phase.</div>
    </div>
  );
}
