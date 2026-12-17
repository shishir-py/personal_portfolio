import { Navbar } from '../components/EnhancedNavbar';
import { Footer } from '../components/Footer';
import { AnimatedBackground } from '../components/animations/AnimatedBackground';
import { EnhancedHeroSection } from '../components/EnhancedHeroSection';
import { EnhancedSkillsSection } from '../components/EnhancedSkillsSection';
import { EnhancedProjectsSection } from '../components/EnhancedProjectsSection';
import { EnhancedExperienceSection } from '../components/EnhancedExperienceSection';
import { EnhancedEducationSection } from '../components/EnhancedEducationSection';
import { PandaSection } from '../components/panda/PandaAssistant';

export default async function Home() {
  return (
    <main className="min-h-screen relative">
      <AnimatedBackground />
      <Navbar />

      {/* Hero Section */}
      <EnhancedHeroSection />

      {/* Talking 3D panda that answers questions about my resume */}
      <PandaSection />

      {/* Experience Section */}
      <EnhancedExperienceSection />

      {/* Projects Section */}
      <EnhancedProjectsSection />

      {/* Skills Section */}
      <EnhancedSkillsSection />

      {/* Education Section */}
      <EnhancedEducationSection />

      <Footer />
    </main>
  );
}