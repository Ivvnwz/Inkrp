import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { ProfileCard } from "../components/profiles/ProfileCard";
import { fetchDiscoveryProfiles, fetchRecommendedProfiles } from "../services/discovery";
import type { DiscoveryProfile } from "../types/discovery";

const interestFilters = [
  { label: "Para ti", interests: [] },
  { label: "Diseño", interests: ["design", "art", "photography"] },
  { label: "Tecnología", interests: ["technology", "programming"] },
  { label: "Arte y cultura", interests: ["art", "literature", "anime"] },
  { label: "Música", interests: ["music"] },
  { label: "Viajes", interests: ["travel"] },
  { label: "Deporte", interests: ["sports"] },
];

export function HomePage() {
  const [activeFilter, setActiveFilter] = useState("Para ti");
  const [profiles, setProfiles] = useState<DiscoveryProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const filter = interestFilters.find(({ label }) => label === activeFilter) ?? interestFilters[0];
    setLoading(true);
    setError("");

    const load = activeFilter === "Para ti"
      ? fetchRecommendedProfiles(6, controller.signal)
      : fetchDiscoveryProfiles({
          interests: filter.interests,
          sort: "compatibility",
          pageSize: 9,
        }, controller.signal).then(({ profiles: results }) => results);

    load
      .then(setProfiles)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "No se pudieron cargar los perfiles.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [activeFilter]);

  return (
    <div className="page home-page">
      <header className="discovery-heading">
        <div>
          <p className="eyebrow">Encuentra tu gente</p>
          <h1>Un mundo de personas por descubrir.</h1>
          <p>Historias, ideas y conexiones que empiezan con un hola.</p>
        </div>
      </header>

      <nav className="discovery-filters" aria-label="Filtrar perfiles">
        {interestFilters.map(({ label }) => (
          <button
            key={label}
            className={`discovery-filter${activeFilter === label ? " active" : ""}`}
            onClick={() => setActiveFilter(label)}
            aria-pressed={activeFilter === label}
          >
            {label}
          </button>
        ))}
      </nav>

      {loading ? (
        <div className="discovery-status" role="status">Cargando perfiles...</div>
      ) : error ? (
        <div className="discovery-status error" role="alert">{error}</div>
      ) : profiles.length ? (
        <section className="profiles-grid discovery-grid" aria-label="Perfiles para descubrir">
          {profiles.map((profile) => <ProfileCard key={profile.id} profile={profile} />)}
        </section>
      ) : (
        <div className="empty-state">Todavía no hay perfiles en esta categoría.</div>
      )}

      <footer className="discovery-footer">
        <span>Conexiones reales. A tu ritmo.</span>
        <Link to="/explore">Seguir descubriendo <ArrowRight size={15} /></Link>
      </footer>
    </div>
  );
}
