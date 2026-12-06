import { Hero } from "@/components/home/hero";
import { StudioSection } from "@/components/home/studio";
import { SelectedWork, IdentityCases } from "@/components/home/selected-work";
import { StatsSection, ToolsSection } from "@/components/home/stats-tools";
import { ContactSection } from "@/components/home/contact";
import { getPublishedProjects, getStats } from "@/lib/data/portfolio";

export default async function HomePage() {
  const [portfolio, stats] = await Promise.all([
    getPublishedProjects(),
    getStats(),
  ]);

  return (
    <>
      {portfolio.source === "demo" && portfolio.notice && (
        <div
          role="status"
          className="border-b border-orange/30 bg-orange-50 px-4 py-2.5 text-center label-mono text-orange-600"
        >
          {portfolio.notice}
        </div>
      )}

      <Hero />
      <StudioSection />
      <SelectedWork projects={portfolio.projects} notice={portfolio.notice} />
      <IdentityCases projects={portfolio.projects} />
      <StatsSection stats={stats} />
      <ToolsSection />
      <ContactSection />
    </>
  );
}
