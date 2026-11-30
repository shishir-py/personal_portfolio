'use client';

import { motion } from 'framer-motion';
import { Code, Database, Brain, BarChart3, Zap, Smartphone, Eye } from 'lucide-react';
import { useState, useEffect } from 'react';

const skillIcons: Record<string, any> = {
  'Data Engineering & Automation': Database,
  'AI & LLM Workflows': Brain,
  'BI & Reporting': BarChart3,
  'Programming': Code,
  'Apps & Deployment': Smartphone,
  'Machine Learning': Zap,
  'default': Eye
};

export const EnhancedSkillsSection = () => {
  const [groupedSkills, setGroupedSkills] = useState<Record<string, any[]>>({});

  useEffect(() => {
    const fetchSkills = async () => {
      try {
        const response = await fetch('/api/skills');
        if (response.ok) {
          const result = await response.json();
          if (result.success) {
            const rawSkills = (result.skills || []).sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));
            const grouped = rawSkills.reduce((acc: Record<string, any[]>, skill: any) => {
              const cat = skill.category || 'Other';
              (acc[cat] = acc[cat] || []).push(skill);
              return acc;
            }, {});
            setGroupedSkills(grouped);
          }
        }
      } catch (error) {
        console.error('Error fetching skills:', error);
      }
    };

    fetchSkills();
  }, []);

  return (
    <section id="skills" className="py-20 px-4 sm:px-6 md:px-8 lg:px-12 bg-dark-200 overflow-hidden">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold mb-6 bg-clip-text text-transparent bg-gradient-to-r from-primary-400 to-primary-600">
            Skills & Tools
          </h2>
          <p className="text-gray-300 text-lg max-w-3xl mx-auto">
            The tools I use every day in production work, and to build my own products.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Object.entries(groupedSkills).map(([category, skills], index) => {
            const Icon = skillIcons[category] || skillIcons.default;
            return (
              <motion.div
                key={category}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                whileHover={{ y: -5 }}
                className="bg-dark-100 rounded-2xl p-6 border border-gray-700/50 hover:border-primary-500/30 transition-all duration-300"
              >
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-3 bg-primary-500/10 rounded-lg text-primary-400">
                    <Icon size={24} />
                  </div>
                  <h3 className="text-xl font-bold text-white">{category}</h3>
                </div>

                <div className="flex flex-wrap gap-2">
                  {skills.map((skill: any) => (
                    <span
                      key={skill.id}
                      className="px-3 py-1.5 bg-dark-200 text-gray-300 rounded-lg text-sm border border-gray-700 hover:border-primary-500/50 hover:text-white transition-colors cursor-default"
                    >
                      {skill.name}
                    </span>
                  ))}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
