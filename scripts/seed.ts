import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed...');

  try {
    // Get admin credentials from environment variables or use defaults
    const adminEmail = process.env.ADMIN_EMAIL || 'sheahead22@gmail.com';
    const adminPassword = process.env.ADMIN_PASSWORD || '$h!$h!r@he@d22@gmail.com';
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

    // Create profile
    console.log('📝 Creating profile...');
    await prisma.profile.create({
      data: {
        fullName: 'Tara Prasad Pandey',
        title: 'Senior Data Scientist & AI Engineer',
        bio: 'Passionate data scientist with 5+ years of experience in machine learning, artificial intelligence, and data analytics. Experienced in creating automated reporting systems, machine learning models, and interactive dashboards that help businesses make data-driven decisions.',
        shortBio: 'Data Scientist specializing in ML, Analytics & AI Solutions',
        location: 'Kathmandu, Nepal',
        email: 'tara.prasad@example.com', // Updated email
        phone: '+977 9812345678',
        profilePic: '/1000079466.jpg',
        resume: '/tara_prasad_cv.pdf',
        socialLinks: {
          linkedin: 'https://linkedin.com/in/taraprasad',
          github: 'https://github.com/taraprasad',
          twitter: 'https://twitter.com/taraprasad'
        }
      },
    });
    console.log('Profile created');

    // Create skills (Comprehensive list from seed-final.js)
    console.log('🎯 Creating skills...');
    const skills = [
      { name: 'Python', level: 95, category: 'Programming Languages', order: 1 },
      { name: 'R', level: 85, category: 'Programming Languages', order: 2 },
      { name: 'SQL', level: 90, category: 'Programming Languages', order: 3 },
      { name: 'JavaScript', level: 80, category: 'Programming Languages', order: 4 },
      { name: 'Machine Learning', level: 92, category: 'Data Science', order: 5 },
      { name: 'Deep Learning', level: 88, category: 'Data Science', order: 6 },
      { name: 'Data Visualization', level: 90, category: 'Data Science', order: 7 },
      { name: 'Statistical Analysis', level: 93, category: 'Data Science', order: 8 },
      { name: 'TensorFlow', level: 85, category: 'Machine Learning', order: 9 },
      { name: 'PyTorch', level: 82, category: 'Machine Learning', order: 10 },
      { name: 'Scikit-learn', level: 95, category: 'Machine Learning', order: 11 },
      { name: 'Pandas', level: 98, category: 'Machine Learning', order: 12 },
      { name: 'MongoDB', level: 85, category: 'Databases', order: 13 },
      { name: 'PostgreSQL', level: 88, category: 'Databases', order: 14 },
      { name: 'MySQL', level: 82, category: 'Databases', order: 15 },
      { name: 'Docker', level: 75, category: 'Tools & Technologies', order: 16 },
      { name: 'Git', level: 92, category: 'Tools & Technologies', order: 17 },
      { name: 'AWS', level: 78, category: 'Tools & Technologies', order: 18 },
      { name: 'React', level: 85, category: 'Frameworks', order: 19 },
      { name: 'Next.js', level: 82, category: 'Frameworks', order: 20 },
      { name: 'FastAPI', level: 88, category: 'Frameworks', order: 21 },
      { name: 'Problem Solving', level: 95, category: 'Soft Skills', order: 22 },
      { name: 'Communication', level: 90, category: 'Soft Skills', order: 23 },
      { name: 'Team Leadership', level: 85, category: 'Soft Skills', order: 24 }
    ];

    for (const skill of skills) {
      await prisma.skill.create({ data: skill });
    }
    console.log(`Created ${skills.length} skills`);

    // Create experiences (Using companies from seed.ts but updated titles/descriptions to be more impactful)
    console.log('💼 Creating experiences...');
    const experiences = [
      {
        title: 'Data And Automation Analyst', // Upgraded title based on Profile Title
        company: 'Rippey AI',
        location: 'Kathmandu, Nepal',
        startDate: new Date('2022-03-01'),
        current: true,
        description: 'Leading AI and data analysis initiatives. Developed an automated reporting system that saved 15 hours of manual work weekly. Architected and deployed deep learning classification systems for customer feedback analysis using TensorFlow and NLP.',
        order: 1,
      },
      {
        title: 'Data Analyst',
        company: 'Tech Innovations Nepal',
        location: 'Kathmandu, Nepal',
        startDate: new Date('2020-06-01'),
        endDate: new Date('2022-02-28'),
        current: false,
        description: 'Analyzed business data to identify trends and opportunities. Created interactive dashboards using Tableau and PowerBI. Automated monthly reporting pipelines using Python and SQL.',
        order: 2,
      },
      {
        title: 'Junior Data Scientist',
        company: 'DataMinds',
        location: 'Kathmandu, Nepal',
        startDate: new Date('2018-08-01'),
        endDate: new Date('2020-05-31'),
        current: false,
        description: 'Assisted in developing predictive models using Python and TensorFlow. Performed extensive data cleaning and preprocessing. Created data visualization reports for stakeholders.',
        order: 3,
      },
    ];

    for (const experience of experiences) {
      await prisma.experience.create({ data: experience });
    }
    console.log('Experience entries created');

    // Create education (From seed.ts)
    console.log('🎓 Creating education...');
    const educations = [
      {
        institution: 'Tribhuvan University',
        degree: 'Master of Science',
        field: 'Computer Science', // specialized in Data Science
        location: 'Kathmandu, Nepal',
        startDate: new Date('2016-08-01'),
        endDate: new Date('2018-05-31'),
        current: false,
        description: 'Focused on machine learning and data mining. Thesis on "Predictive Analytics for Agricultural Yield in Nepal". Graduated with distinction.',
        order: 1,
      },
      {
        institution: 'Kathmandu University',
        degree: 'Bachelor of Science',
        field: 'Computer Science',
        location: 'Dhulikhel, Nepal',
        startDate: new Date('2012-08-01'),
        endDate: new Date('2016-05-31'),
        current: false,
        description: 'Specialized in software engineering and database systems. Final year project on "Machine Learning for Nepali Language Processing".',
        order: 2,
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

**Live app:** [Promo Studio](https://promo-studio-production-91ed.up.railway.app/) (sign-in required)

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
        demoUrl: 'https://promo-studio-production-91ed.up.railway.app/',
        featured: false,
        tags: ['AI Voice', 'Video Generation', 'Automation', 'ElevenLabs', 'Railway'],
        order: 5
      }
    ];

    for (const project of projects) {
      await prisma.project.create({ data: project });
    }
    console.log(`Created ${projects.length} projects`);

    // Create certificates (From seed-final.js)
    console.log('🏆 Creating certificates...');
    const certificates = [
      {
        name: 'Machine Learning Specialization',
        issuer: 'Stanford University (Coursera)',
        issueDate: new Date('2023-05-15'),
        expiryDate: null,
        credentialId: 'ML-CERT-2023-001',
        credentialUrl: 'https://coursera.org/verify/specialization/ML123456',
        description: 'Comprehensive machine learning course covering supervised learning, unsupervised learning, and neural networks.',
        image: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=400&h=300&fit=crop',
        order: 1
      },
      {
        name: 'AWS Certified Machine Learning - Specialty',
        issuer: 'Amazon Web Services',
        issueDate: new Date('2023-08-20'),
        expiryDate: new Date('2026-08-20'),
        credentialId: 'AWS-ML-2023-789',
        credentialUrl: 'https://aws.amazon.com/verification',
        description: 'Validates expertise in building, training, tuning, and deploying machine learning models on AWS.',
        image: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=400&h=300&fit=crop',
        order: 2
      },
      {
        name: 'Deep Learning Specialization',
        issuer: 'DeepLearning.AI (Coursera)',
        issueDate: new Date('2022-12-10'),
        expiryDate: null,
        credentialId: 'DL-SPEC-2022-456',
        credentialUrl: 'https://coursera.org/verify/specialization/DL789012',
        description: 'Advanced deep learning course covering neural networks, CNNs, RNNs, and transformer architectures.',
        image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=300&fit=crop',
        order: 3
      },
      {
        name: 'Google Data Analytics Certificate',
        issuer: 'Google (Coursera)',
        issueDate: new Date('2021-09-30'),
        expiryDate: null,
        credentialId: 'GDA-2021-321',
        credentialUrl: 'https://coursera.org/verify/professional-cert/GDA456789',
        description: 'Professional certificate in data analytics covering data cleaning, analysis, and visualization.',
        image: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=400&h=300&fit=crop',
        order: 4
      }
    ];

    for (const certificate of certificates) {
      await prisma.certificate.create({ data: certificate });
    }
    console.log(`Created ${certificates.length} certificates`);

    // Create blog posts (From seed-final.js - rich content)
    console.log('📝 Creating blog posts...');
    const posts = [
      {
        title: 'The Future of Machine Learning in Nepal: Opportunities and Challenges',
        slug: 'future-machine-learning-nepal',
        excerpt: 'Exploring the potential of machine learning in Nepal\'s context, examining current opportunities, challenges, and the path forward for AI adoption in various sectors.',
        content: `# The Future of Machine Learning in Nepal: Opportunities and Challenges

## Introduction

Nepal stands at a unique crossroads in the digital revolution. While the country faces traditional development challenges, it also possesses tremendous potential to leapfrog technological barriers through strategic adoption of machine learning and artificial intelligence.

## Current Landscape

### Opportunities
1. **Agriculture**: With 65% of the population dependent on agriculture, ML can revolutionize crop prediction, yield optimization, and market analysis
2. **Healthcare**: Remote diagnostics and predictive healthcare models can address the shortage of medical professionals
3. **Education**: Personalized learning systems can overcome geographical barriers
4. **Tourism**: Intelligent recommendation systems and predictive analytics for tourism planning
5. **Financial Services**: ML-powered financial inclusion and risk assessment

### Success Stories
- **Digital Payment Systems**: The rapid adoption of digital payments shows Nepal's readiness for technological change
- **Hydropower Optimization**: ML models for predicting water flow and optimizing energy production
- **Disaster Management**: Early warning systems using satellite data and ML algorithms

## Challenges

### Infrastructure
- Limited internet connectivity in rural areas
- Insufficient computing infrastructure
- Power supply inconsistencies

### Human Resources
- Shortage of skilled ML practitioners
- Limited specialized educational programs
- Brain drain to international markets

### Data Availability
- Lack of structured datasets
- Data privacy and security concerns
- Limited government data accessibility

## Recommendations

1. **Government Initiatives**
   - Establish national AI strategy
   - Invest in digital infrastructure
   - Create data sharing policies

2. **Educational Reforms**
   - Integrate ML/AI in university curricula
   - Establish research centers
   - Industry-academia partnerships

3. **Private Sector Engagement**
   - Encourage ML startups
   - Corporate training programs
   - International collaborations

## Conclusion

Nepal has the potential to become a significant player in the ML ecosystem. With proper planning, investment in education and infrastructure, and strategic partnerships, the country can harness the power of machine learning to solve its unique challenges and create new opportunities for economic growth.

The journey requires collective effort from government, academia, and industry, but the potential rewards – improved healthcare, increased agricultural productivity, better education, and enhanced disaster preparedness – make this investment crucial for Nepal's future.`,
        coverImage: 'https://images.unsplash.com/photo-1555949963-aa79dcee981c?w=800&h=600&fit=crop',
        tags: ['Machine Learning', 'Nepal', 'AI', 'Technology', 'Development'],
        published: true,
        views: 1247,
      },
      {
        title: 'Data Visualization Best Practices: Making Data Tell Compelling Stories',
        slug: 'data-visualization-best-practices',
        excerpt: 'A comprehensive guide to creating effective data visualizations that communicate insights clearly and drive decision-making.',
        content: `# Data Visualization Best Practices: Making Data Tell Compelling Stories

## Why Data Visualization Matters

In our data-driven world, the ability to transform complex datasets into clear, actionable insights is invaluable. Effective data visualization bridges the gap between raw data and understanding, enabling stakeholders to make informed decisions quickly.

## Core Principles

### 1. Know Your Audience
- **Executive Level**: High-level summaries, key metrics, trends
- **Analysts**: Detailed breakdowns, drill-down capabilities
- **General Public**: Simple, intuitive charts with clear messages

### 2. Choose the Right Chart Type
- **Bar Charts**: Comparing categories
- **Line Charts**: Showing trends over time
- **Scatter Plots**: Exploring relationships
- **Heatmaps**: Displaying patterns in large datasets
- **Geographic Maps**: Location-based data

### 3. Design for Clarity
- Use consistent color schemes
- Avoid chart junk (unnecessary decorative elements)
- Ensure adequate white space
- Make text readable (appropriate font sizes)
- Include clear titles and labels

## Advanced Techniques

### Interactive Dashboards
Modern data visualization tools allow for:
- **Filtering**: Users can focus on specific data subsets
- **Drill-down**: Navigate from summary to detailed views
- **Real-time Updates**: Display live data streams
- **Cross-filtering**: Selections in one chart affect others

### Color Psychology in Data Viz
- **Red**: Urgency, danger, negative values
- **Green**: Success, positive trends, go-ahead
- **Blue**: Trust, stability, neutral information
- **Orange**: Caution, moderate priority
- **Gray**: Supporting information, inactive states

## Tools and Technologies

### Popular Visualization Libraries
1. **Python**
   - Matplotlib: Foundation library for plotting
   - Seaborn: Statistical data visualization
   - Plotly: Interactive web-based visualizations
   - Bokeh: Interactive visualization for web applications

2. **R**
   - ggplot2: Grammar of graphics implementation
   - Shiny: Interactive web applications
   - Leaflet: Interactive maps

3. **JavaScript**
   - D3.js: Data-driven documents
   - Chart.js: Simple yet flexible charting
   - Highcharts: Feature-rich charting library

## Conclusion

Effective data visualization is both an art and a science. It requires understanding of design principles, knowledge of appropriate tools, and most importantly, deep empathy for the end user's needs and context.`,
        coverImage: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&h=600&fit=crop',
        tags: ['Data Visualization', 'Analytics', 'Design', 'Best Practices', 'Storytelling'],
        published: true,
        views: 892,
      },
      {
        title: 'Building Scalable Machine Learning Pipelines: From Development to Production',
        slug: 'scalable-ml-pipelines',
        excerpt: 'Learn how to design and implement robust machine learning pipelines that can handle real-world scale and complexity.',
        content: `# Building Scalable Machine Learning Pipelines: From Development to Production

## Introduction

Moving machine learning models from development to production is one of the most challenging aspects of data science. This guide covers the essential components and best practices for building scalable ML pipelines that work in real-world scenarios.

## Pipeline Architecture

### Core Components

1. **Data Ingestion**
   - Batch processing systems
   - Real-time streaming
   - Data validation and quality checks
   - Schema evolution handling

2. **Feature Engineering**
   - Feature stores for consistency
   - Automated feature generation
   - Feature versioning and lineage
   - Real-time feature computation

3. **Model Training**
   - Automated hyperparameter tuning
   - Cross-validation strategies
   - Model versioning and registry
   - Distributed training capabilities

4. **Model Deployment**
   - A/B testing frameworks
   - Canary deployments
   - Load balancing and scaling
   - Rollback mechanisms

5. **Monitoring and Observability**
   - Performance monitoring
   - Data drift detection
   - Model degradation alerts
   - Business metric tracking

## Technology Stack

### Cloud Platforms
- **AWS**: SageMaker, Lambda, Kinesis
- **Google Cloud**: AI Platform, DataFlow, BigQuery ML
- **Azure**: Machine Learning Studio, Data Factory

### Open Source Tools
- **Orchestration**: Airflow, Prefect, Kubeflow
- **Feature Stores**: Feast, Tecton, Hopsworks
- **Model Serving**: MLflow, Seldon, KServe
- **Monitoring**: Evidently AI, Whylabs, Fiddler

## Conclusion

Building scalable ML pipelines requires careful consideration of architecture, tooling, and operational practices. The key is to start simple and evolve incrementally, always keeping production requirements in mind.`,
        coverImage: 'https://images.unsplash.com/photo-1518432031352-d6fc5c10da5a?w=800&h=600&fit=crop',
        tags: ['Machine Learning', 'MLOps', 'Scalability', 'Production', 'DevOps'],
        published: false,
        views: 0,
      }
    ];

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