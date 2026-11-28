import { Users } from "lucide-react";

const communities = [
  ["Digital Artists", "18.2k", "#7C3AED"],
  ["Indie Games", "12.8k", "#2563EB"],
  ["Analog Film", "9.4k", "#A16207"],
];

export function CommunitiesPage() {
  return (
    <div className="page">
      <header className="page-header"><div><p className="eyebrow">Community</p><h1>Communities</h1></div></header>
      <section className="communities-grid">
        {communities.map(([name, members, color]) => (
          <article className="community-card" key={name}>
            <div className="community-icon" style={{ background: color }}><Users size={20} /></div>
            <h3>{name}</h3>
            <p>{members} members</p>
            <button className="secondary-button">Explore</button>
          </article>
        ))}
      </section>
    </div>
  );
}
