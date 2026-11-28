import { SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import { ProfileCard } from "../components/profiles/ProfileCard";
import { fetchDiscoveryProfiles } from "../services/discovery";
import type { DiscoveryPage } from "../types/discovery";

const interestFilters = [
  { label: "Todos", interests: [] },
  { label: "Diseño", interests: ["design", "art", "photography"] },
  { label: "Música", interests: ["music"] },
  { label: "Tecnología", interests: ["technology", "programming"] },
  { label: "Arte", interests: ["art", "photography", "literature"] },
  { label: "Viajes", interests: ["travel"] },
];

export function ExplorePage() {
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("Todos");
  const [sort, setSort] = useState<"recent" | "followers" | "compatibility" | "random">("recent");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<DiscoveryPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const interest = interestFilters.find(({ label }) => label === activeFilter) ?? interestFilters[0];
    const timeout = window.setTimeout(() => {
      setLoading(true);
      setError("");
      fetchDiscoveryProfiles({
        query: query.trim(),
        interests: interest.interests,
        sort,
        page,
        pageSize: 9,
      }, controller.signal)
        .then(setResult)
        .catch((cause: unknown) => {
          if (!controller.signal.aborted) {
            setError(cause instanceof Error ? cause.message : "No se pudieron cargar los perfiles.");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 250);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [query, activeFilter, sort, page]);

  function chooseFilter(label: string) {
    setActiveFilter(label);
    setPage(1);
  }

  function chooseSort(value: string) {
    if (value === "recent" || value === "followers" || value === "compatibility" || value === "random") {
      setSort(value);
      setPage(1);
    }
  }

  return (
    <div className="page">
      <header className="page-header explore-header">
        <div>
          <p className="eyebrow">Encuentra tu gente</p>
          <h1>Perfiles para descubrir</h1>
        </div>
        <div className="explore-actions">
          <label className="secondary-button sort-control"><SlidersHorizontal size={16} />
            <select value={sort} onChange={(event) => chooseSort(event.target.value)} aria-label="Ordenar perfiles">
              <option value="recent">Recientes</option>
              <option value="followers">Más seguidores</option>
              <option value="compatibility">Compatibilidad</option>
              <option value="random">Aleatorio</option>
            </select>
          </label>
        </div>
      </header>

      <div className="explore-toolbar">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar perfiles o intereses"
          aria-label="Buscar perfiles"
        />
        <div className="filter-chips" aria-label="Filtrar por intereses">
          {interestFilters.map(({ label }) => (
            <button key={label} className={`chip${activeFilter === label ? " active" : ""}`} onClick={() => chooseFilter(label)} aria-pressed={activeFilter === label}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="discovery-status" role="status">Cargando perfiles...</div>
      ) : error ? (
        <div className="discovery-status error" role="alert">{error}</div>
      ) : result?.profiles.length ? (
        <section className="profiles-grid" aria-label="Perfiles">
          {result.profiles.map((profile) => (
            <ProfileCard key={profile.id} profile={profile} />
          ))}
        </section>
      ) : (
        <div className="empty-state">No se encontraron perfiles.</div>
      )}
      {!loading && !error && sort !== "random" && result && result.total > result.pageSize && (
        <nav className="discovery-pagination" aria-label="Paginación">
          <button className="secondary-button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Anterior</button>
          <span>Página {result.page} · {result.total} perfiles</span>
          <button className="secondary-button" disabled={page * result.pageSize >= result.total} onClick={() => setPage((current) => current + 1)}>Siguiente</button>
        </nav>
      )}
      {!loading && !error && result?.truncated && (
        <p className="discovery-cap-note">El orden seleccionado se calcula sobre los 1.000 perfiles más recientes.</p>
      )}
    </div>
  );
}
