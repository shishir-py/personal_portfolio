import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed...');

  try {
    // Get admin credentials from environment variables or use defaults
    const adminEmail = process.env.ADMIN_EMAIL || 'sheahead22@gmail.com';
    // No default password: the admin account is only (re)created when ADMIN_PASSWORD is set
    const adminPassword = process.env.ADMIN_PASSWORD;
    const adminName = process.env.ADMIN_NAME || 'Tara Prasad Pandey';

    console.log(`📧 Using admin email: ${adminEmail}`);

    // Clear existing data
    console.log('🗑️  Clearing existing data...');
    // Delete in order to avoid foreign key constraints (though MongoDB doesn't strictly enforce them, Prisma might check connected records)
    // Deleting child records first
    await prisma.comment.deleteMany({});
    await prisma.visitor.deleteMany({});
    await prisma.post.deleteMany({});
    await prisma.certificate.deleteMany({});
    await prisma.project.deleteMany({});
    await prisma.skill.deleteMany({});
    await prisma.education.deleteMany({});
    await prisma.experience.deleteMany({});
    await prisma.profile.deleteMany({});
    if (adminPassword) {
      await prisma.user.deleteMany({});

      // Create admin user
      console.log('👤 Creating admin user...');
      const hashedPassword = await hash(adminPassword, 12);

      await prisma.user.create({
        data: {
          email: adminEmail,
          name: adminName,
          password: hashedPassword,
          role: 'admin',
        },
      });
      console.log('Admin user created');
    } else {
      console.warn('⚠️  ADMIN_PASSWORD not set: keeping the existing admin user unchanged');
    }

    // Create profile
    console.log('📝 Creating profile...');
    await prisma.profile.create({
      data: {
        fullName: 'Tara Prasad Pandey',
        title: 'AI Pipeline & Data Automation Analyst',
        bio: 'I build AI workflows, data pipelines and automated reporting for Rippey AI, a US document-automation company — and ship my own AI tools and Android apps.\nOver three years I was promoted from Process Analyst to Automation Analyst, Data Analyst and now AI Pipeline & Prompt Analyst. Today I configure and tune the company\'s proprietary AI system to build client-specific document workflows, and I have brought false-positive rates down to 1–3% across client deployments through data-driven prompt tuning.\nBefore that I built the company\'s reporting system from scratch: MongoDB aggregation pipelines, Python and Google Apps Script automations, and Looker dashboards used by management and every department.\nOutside work I design, build and publish my own products — NeuronClip (AI video clipping), Promo Studio (Nepali AI promo reels) and three Android apps on Google Play.',
        shortBio: 'AI pipeline & data automation analyst: AI workflows, MongoDB pipelines, automated reporting and dashboards.',
        location: 'Kathmandu, Nepal',
        email: 'sheahead22@gmail.com',
        phone: '+977 9840767538',
        profilePic: '/1000079466.jpg',
        resume: '/tara_prasad_cv.pdf',
        socialLinks: {
          linkedin: 'https://linkedin.com/in/brainwave1999/',
          github: 'https://github.com/shishir-py'
        }
      },
    });
    console.log('Profile created');

    // Create skills (grouped by how I use them; no self-rated percentages)
    console.log('🎯 Creating skills...');
    const skillGroups: Record<string, string[]> = {
      'AI & LLM Workflows': ['Prompt engineering', 'AI workflow design', 'LLM output evaluation', 'False-positive / error-rate analysis', 'OpenAI & Gemini APIs'],
      'Data Engineering & Automation': ['MongoDB aggregation pipelines', 'Python automation', 'Google Apps Script', 'ETL & data cleaning', 'Web scraping (Playwright)'],
      'BI & Reporting': ['Looker', 'Power BI (PL-300 in progress)', 'Dashboard design', 'Automated email reports', 'Matplotlib'],
      'Programming': ['Python', 'JavaScript', 'SQL', 'Pandas', 'NumPy'],
      'Machine Learning': ['scikit-learn', 'TensorFlow', 'Classification models', 'Feature engineering'],
      'Apps & Deployment': ['Android (Google Play)', 'Firebase', 'Railway', 'GitHub Actions', 'Git'],
    };
    const skills = Object.entries(skillGroups).flatMap(([category, names], groupIndex) =>
      names.map((name, i) => ({ name, level: 0, category, order: groupIndex * 10 + i }))
    );

    for (const skill of skills) {
      await prisma.skill.create({ data: skill });
    }
    console.log(`Created ${skills.length} skills`);

    // Create experiences (from resume)
    console.log('💼 Creating experiences...');
    const experiences = [
      {
        title: 'AI Pipeline & Prompt Analyst',
        company: 'Rippey AI',
        location: 'Louisville, CO (Remote)',
        startDate: new Date('2026-05-01'),
        current: true,
        description: '• Configure the company\'s proprietary AI system to build automated document workflows for onboarding clients, translating custom business requirements into precise model instructions\n• Design, test and refine prompts with structured prompt-engineering methods to meet client quality standards\n• Reduced false-positive rates to 1.02% and 2% on two client workflows and 3% on a third through iterative, data-driven prompt tuning\n• Evaluate model accuracy and error metrics across client deployments, working with onboarding and engineering teams',
        order: 1,
      },
      {
        title: 'Data Analyst',
        company: 'Rippey AI',
        location: 'Louisville, CO (Remote)',
        startDate: new Date('2024-11-01'),
        endDate: new Date('2026-05-01'),
        current: false,
        description: '• Built and optimized complex MongoDB queries and aggregation pipelines for business intelligence and reporting\n• Automated recurring reports with Python, significantly reducing manual effort\n• Built Looker reports and dashboards for real-time monitoring of key metrics used by management\n• Collected, cleaned and transformed large datasets for accurate reporting',
        order: 2,
      },
      {
        title: 'Automation Analyst',
        company: 'Rippey AI',
        location: 'Louisville, CO (Remote)',
        startDate: new Date('2024-05-01'),
        endDate: new Date('2024-11-01'),
        current: false,
        description: '• Built and maintained automated data pipelines with Python and Google Apps Script, reducing manual reporting time\n• Designed MongoDB aggregation pipelines for data processing and analytics\n• Created automated data-visualization systems for real-time business insight\n• Led cross-functional work on process optimization and automation',
        order: 3,
      },
      {
        title: 'Process Analyst',
        company: 'Rippey AI',
        location: 'Louisville, CO (Remote)',
        startDate: new Date('2023-09-01'),
        endDate: new Date('2024-05-01'),
        current: false,
        description: '• Prepared and verified source data, finding and fixing data-quality issues\n• Executed and verified data-extraction scripts, including dashboard email extraction\n• Worked with cross-functional teams to turn data visualizations into recommendations',
        order: 4,
      },
      {
        title: 'Machine Learning Associate',
        company: 'Binary Logic Pvt. Ltd.',
        location: 'Kathmandu, Nepal',
        startDate: new Date('2023-06-01'),
        endDate: new Date('2023-08-31'),
        current: false,
        description: '• Cleaned and preprocessed datasets for machine learning applications\n• Contributed to model-development code and documented experiments and results',
        order: 5,
      },
    ];

    for (const experience of experiences) {
      await prisma.experience.create({ data: experience });
    }
    console.log('Experience entries created');

    // Create education (from resume)
    console.log('🎓 Creating education...');
    const educations = [
      {
        institution: 'Pokhara University (Crimson College of Technology)',
        degree: 'Bachelor',
        field: 'Computer Information Systems (BCIS)',
        location: 'Butwal, Nepal',
        startDate: new Date('2017-09-01'),
        endDate: new Date('2022-08-31'),
        current: false,
        description: 'Coursework in programming, databases, computer architecture, operations management and business research.',
        order: 1,
      },
    ];

    for (const education of educations) {
      await prisma.education.create({ data: education });
    }
    console.log('Education entries created');

    // Create projects (From seed-final.js - rich content)
    console.log('🚀 Creating projects...');
    const projects = [
      {
        title: 'NeuronClip — AI Video Clipping',
        slug: 'neuronclip',
        description: 'Web app that turns long videos (podcasts, interviews, streams) into short vertical clips with captions, branding and ready-to-post text for Reels, Shorts and Facebook.',
        content: `# NeuronClip

**Live:** [neuronclip.com](https://neuronclip.com)

## What it does
NeuronClip turns long videos — podcasts, interviews, streams and talks — into short vertical clips that are ready to post.

- AI picks the strongest moments from the video
- Reframes each clip for vertical (9:16) video
- Adds animated captions and your logo
- Writes the title, caption and hashtags for each platform (Instagram Reels, YouTube Shorts, Facebook)
- You review and approve clips before posting

## How it's built
- Web app with an AI clip-suggestion pipeline and automated video rendering
- Hosted on Railway with a custom domain behind Cloudflare

## Why I built it
Clipping long videos by hand takes hours. NeuronClip automates the repetitive part so creators only make the final call.`,
        coverImage: 'https://neuronclip.com/logo.png',
        demoUrl: 'https://neuronclip.com',
        featured: true,
        tags: ['AI', 'Video Automation', 'Web App', 'Railway', 'SaaS'],
        order: 1
      },
      {
        title: 'Ship It: Couple & Love Test',
        slug: 'ship-it',
        description: 'Android app live on Google Play: a love calculator with shareable cards, plus a private space for couples with games, love notes and a shared memory tree.',
        content: `# Ship It: Couple & Love Test

**Get it on Google Play:** [Ship It](https://play.google.com/store/apps/details?id=app.shipit.love)

## What it does
- **Love calculator:** enter two names and birthdays to get a love percentage, a ship name, a verdict and a card to share
- Relationship types: couple, crush, married, best friends or siblings — plus a "toxic meter"
- **Couple space:** track days together, play couple games, send love notes and gifts, and grow a memory tree of the relationship

## How it's built
- Android app published to Google Play in all countries
- Backend API hosted on Railway
- Firebase push notifications and AdMob monetization
- Release builds automated with GitHub Actions`,
        coverImage: 'https://play-lh.googleusercontent.com/z74ssrhmT9zPQ5Rlq3JTfBi4CpxFLdAFB56tbj4xtjI1RBI706GTuPYvchrEE8YhHJSw3tyv3IiWyF9fMIIK=s512-rw',
        demoUrl: 'https://play.google.com/store/apps/details?id=app.shipit.love',
        featured: true,
        tags: ['Android', 'Google Play', 'Firebase', 'AdMob', 'Railway'],
        order: 2
      },
      {
        title: 'Mero Khata: Expense Tracker',
        slug: 'mero-khata',
        description: 'Privacy-first Android expense tracker for Nepal that turns bank and wallet SMS into transactions — fully offline and encrypted.',
        content: `# Mero Khata (मेरो खाता)

**Get it on Google Play:** [Mero Khata](https://play.google.com/store/apps/details?id=app.merokhata.tracker)

## What it does
Mero Khata keeps track of your money without sending it anywhere.

- Reads bank and wallet SMS on the phone and turns them into transactions you review — Global IME, Nabil, Machhapuchchhre (MBL) and many other banks and wallets are recognised
- Nothing is added until you confirm it
- Skips OTPs, verification codes, promotions and personal messages

## Private by design
- No internet permission, no account, no ads, no analytics
- Encrypted on-device database (AES-256) and encrypted backups
- Optional app lock with fingerprint or password

## Made for Nepal
- Dates in Bikram Sambat (BS) or AD, with reports by BS month and year
- NPR amounts and Nepali bank formats

## Technical highlights
- SMS parsing rules that extract amount, account, type and merchant from many bank formats
- Release builds automated with GitHub Actions`,
        coverImage: 'https://play-lh.googleusercontent.com/Bf83aE1yQoFTC5fIyMvaF8Ty0Efowa_XBGBHKp_VAFDjUx3QOYe71oTm--Yn_ZsjsMArJE8RuHf8sEvUpstKKQ=s512-rw',
        githubUrl: 'https://github.com/shishir-py/mero_khata-releases-',
        demoUrl: 'https://play.google.com/store/apps/details?id=app.merokhata.tracker',
        featured: true,
        tags: ['Android', 'Data Extraction', 'SMS Parsing', 'Privacy', 'Google Play'],
        order: 3
      },
      {
        title: 'Loksewa Pro: Lok Sewa Tayari',
        slug: 'loksewa-pro',
        description: 'Exam prep app for Nepal\'s Public Service Commission and bank exams, with syllabus-wise practice, timed mock tests with negative marking, and offline study.',
        content: `# Loksewa Pro

**Get it on Google Play:** [Loksewa Pro](https://play.google.com/store/apps/details?id=np.loksewapro.app)

## What it does
A complete preparation app for Nepal's Public Service Commission (PSC) and bank exams: Kharidar, Nayab Subba, Section Officer (Adhikrit), Nepal Rastra Bank (NRB) and commercial banks.

- Chapter-by-chapter practice across the syllabus: General Knowledge, Constitution of Nepal, history, geography, science, public management, IQ, maths, Nepali, English, computer and banking
- Timed mock tests with negative marking
- Works offline

*Independent study material — not affiliated with the Public Service Commission or the Government of Nepal.*`,
        coverImage: 'https://play-lh.googleusercontent.com/V_A2tdVUEAZjvowPgi32-rWEzERfsuuVaHxo3W2QMBxiG7oJnsvLzbMhyCmU4YUdQPz7tVzoWGhNVpUP3Ux5xcg=s512-rw',
        demoUrl: 'https://play.google.com/store/apps/details?id=np.loksewapro.app',
        featured: false,
        tags: ['Android', 'EdTech', 'Offline-first', 'Google Play'],
        order: 4
      },
      {
        title: 'Promo Studio — Nepali Promo Reels',
        slug: 'promo-studio',
        description: 'Web app that generates Nepali promo reel videos from a script template, with natural AI voice-over — built for local businesses and automated social posting.',
        content: `# Promo Studio

## What it does
Promo Studio generates short promo reels in Nepali from a script or template.

- Upload one or many script/template JSON files at once
- Natural Nepali voice-over generated with ElevenLabs
- Renders vertical reels ready for Facebook and Instagram
- Works from a phone — deployed as a web app

## Used in automation
Promo Studio also powers an automated pipeline: news is scraped, rewritten into a ~20-second script, rendered as a Reel by Promo Studio and posted to a Facebook Page every 30 minutes — with no manual steps.

## How it's built
- Web app deployed on Railway
- ElevenLabs text-to-speech for Nepali voices
- Automated video rendering pipeline`,
        demoUrl: process.env.PROMO_STUDIO_URL || undefined,
        featured: false,
        tags: ['AI Voice', 'Video Generation', 'Automation', 'ElevenLabs', 'Railway'],
        order: 5
      },
      {
        title: 'Automated Nepali News Reels Pipeline',
        slug: 'news-reels-automation',
        description: 'End-to-end automation that scrapes news, rewrites it into short scripts, renders Nepali voice-over Reels and posts them to a Facebook Page every 30 minutes — with no manual steps.',
        content: `# Automated Nepali News Reels Pipeline

## What it does
A fully automated content pipeline that runs every 30 minutes, 24/7:

1. **Scrape** — a Playwright scraper collects new posts from public news pages through a residential proxy and writes them to a Google Sheet
2. **Rewrite** — each story is rephrased into a ~20-second script
3. **Render** — Promo Studio turns the script into a vertical Reel with a natural Nepali AI voice (ElevenLabs)
4. **Publish** — the Reel is posted to a Facebook Page through the Graph API, with a photo card as fallback if a render fails

## How it's built
- Python + Playwright scraper, Google Sheets as the queue
- Facebook Graph API for publishing
- Both services scheduled on Railway, so it runs even when my laptop is off
- Fallbacks at every step so one failure never stops the pipeline

## Skills shown
Web scraping, scheduling, API integration, error handling and fallbacks, and AI content generation — the same skills I use for business automation.`,
        tags: ['Automation', 'Python', 'Playwright', 'Facebook Graph API', 'Railway'],
        featured: true,
        order: 6
      },
      {
        title: 'Deep Learning Image Classification',
        slug: 'deep-learning-classification',
        description: 'CNN models for image classification with automated data preprocessing pipelines.',
        content: `# Deep Learning Image Classification

**Code:** [GitHub](https://github.com/shishir-py/Classification-using-Deep-learning)

## What it does
- Designed and trained convolutional neural network (CNN) models for image classification
- Built automated data-preprocessing pipelines for the training data

## Tech
Python, TensorFlow, NumPy, Pandas, Jupyter

See also my [machine learning projects collection](https://github.com/shishir-py/ml-projects): regression and classification examples including sales forecasting, machine-failure detection and credit-card fraud detection.`,
        githubUrl: 'https://github.com/shishir-py/Classification-using-Deep-learning',
        tags: ['Machine Learning', 'Deep Learning', 'TensorFlow', 'Python'],
        featured: false,
        order: 7
      }
    ];

    for (const project of projects) {
      await prisma.project.create({ data: project });
    }
    console.log(`Created ${projects.length} projects`);

    // Create certificates (From seed-final.js)
    console.log('🏆 Creating certificates...');
    // Add real certificates here once their issue dates are confirmed (e.g. DataCamp Data Analyst Associate)
    const certificates: any[] = [];

    for (const certificate of certificates) {
      await prisma.certificate.create({ data: certificate });
    }
    console.log(`Created ${certificates.length} certificates`);

    // Create blog posts (From seed-final.js - rich content)
    console.log('📝 Creating blog posts...');
    // Placeholder blog posts removed; add real posts here
    const posts: any[] = [];

    for (const post of posts) {
      await prisma.post.create({ data: post });
    }
    console.log(`Created ${posts.length} blog posts`);

    console.log('✅ Database seeded successfully!');
  } catch (error) {
    console.error('❌ Error seeding database:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();