import { db } from './index';
import { projects } from './schema/projects';

async function seed() {
  console.log('Seeding database...');

  // Clear existing data first so re-running is safe
  await db.delete(projects);
  console.log('  Cleared existing projects.');

  const sampleProjects = [
    {
      title: 'E-Commerce Mobile App',
      slug: 'ecommerce-mobile-app',
      description:
        'A cross-platform mobile shopping app built with React Native, featuring real-time inventory tracking, push notifications, and a seamless checkout flow.',
      longDescription:
        'Designed and developed a complete e-commerce mobile experience from the ground up. The app supports product browsing with advanced filters, a shopping cart with real-time inventory validation, multiple payment gateways (Stripe, Apple Pay, Google Pay), order tracking with push notifications, and a personalized recommendation engine.\n\nKey technical achievements include implementing optimistic UI updates for cart operations (so the app feels instant even on slow connections), building a custom navigation system that handles deep linking into product pages from push notifications, and reducing the app bundle size by 30% through code splitting and lazy loading.\n\nThe backend integration uses a Node.js API layer with PostgreSQL for transactional data and Redis for session management and cart caching. The app maintains a 4.8-star rating with over 50K downloads.',
      techStack: [
        'react-native',
        'typescript',
        'redux',
        'nodejs',
        'postgresql',
      ],
      role: 'Lead Frontend Developer',
      url: 'https://ecommerce-demo.vercel.app',
      githubUrl: 'https://github.com/usmankhan/ecommerce-app',
      screenshots: [
        {
          src: '/images/projects/ecommerce-1.jpg',
          alt: 'Product listing screen with grid layout',
        },
        {
          src: '/images/projects/ecommerce-2.jpg',
          alt: 'Product detail with add to cart',
        },
        {
          src: '/images/projects/ecommerce-3.jpg',
          alt: 'Checkout flow with payment options',
        },
      ],
      featured: true,
      startDate: '2025-03-01',
      endDate: '2025-08-01',
    },
    {
      title: 'Real-Time Analytics Dashboard',
      slug: 'realtime-dashboard',
      description:
        'An analytics dashboard with real-time data visualization, role-based access control, and exportable reports. Built with Next.js and WebSocket integration.',
      longDescription:
        'Built a comprehensive analytics dashboard that ingests live event streams and renders real-time charts, tables, and alerts. The dashboard supports multiple workspaces with role-based access control (admin, analyst, viewer), drag-and-drop report building, PDF/CSV export, and configurable alert thresholds with email/Slack notifications.\n\nTechnical highlights include a WebSocket layer that handles 50K+ events per minute with sub-second latency to the UI, server-side rendering for instant initial loads followed by client-side hydration for live updates, and a responsive layout system that works seamlessly from mobile phones to wall-mounted displays.\n\nThe architecture uses Next.js ISR for report pages (rebuilding every 5 minutes when data changes), a PostgreSQL database with TimescaleDB for time-series optimization, and Redis pub/sub for cross-instance WebSocket broadcasting in the serverless environment.',
      techStack: [
        'nextjs',
        'react',
        'typescript',
        'tailwindcss',
        'nodejs',
        'postgresql',
      ],
      role: 'Solo Developer',
      url: 'https://dashboard-demo.vercel.app',
      githubUrl: 'https://github.com/usmankhan/realtime-dashboard',
      screenshots: [
        {
          src: '/images/projects/dashboard-1.jpg',
          alt: 'Main dashboard overview with charts',
        },
        {
          src: '/images/projects/dashboard-2.jpg',
          alt: 'Real-time data table with filters',
        },
      ],
      featured: true,
      startDate: '2025-06-01',
      endDate: '2025-11-01',
    },
    {
      title: 'Task Management API',
      slug: 'task-management-api',
      description:
        'A RESTful API for a task management platform with team collaboration features, built with Node.js, Express, and PostgreSQL.',
      longDescription:
        'Designed and implemented a production-grade REST API serving a team task management platform. The API handles user authentication (JWT + refresh tokens), workspace and project organization, task CRUD with assignees and due dates, comments and activity feeds, file attachments via presigned S3 URLs, and full-text search across tasks and comments.\n\nEngineering decisions include a layered architecture (controllers → services → repositories) for testability, comprehensive input validation with Zod schemas, pagination cursors for lists that can grow large, and database migrations managed through Drizzle Kit. The API documentation is auto-generated from the validation schemas and served via a Swagger UI endpoint. Achieved 99.9% uptime over a 4-month period with zero data-loss incidents.',
      techStack: ['nodejs', 'express', 'typescript', 'postgresql', 'git'],
      role: 'Backend Developer',
      url: null,
      githubUrl: 'https://github.com/usmankhan/task-api',
      screenshots: [],
      featured: true,
      startDate: '2024-09-01',
      endDate: '2024-12-01',
    },
    {
      title: 'Personal Finance Tracker',
      slug: 'personal-finance-tracker',
      description:
        'A Next.js web app for tracking personal finances with interactive charts, budget planning, and CSV import/export.',
      longDescription:
        'A full-featured personal finance management tool built to replace spreadsheet-based tracking. Users can connect bank accounts via Plaid (optional), manually log transactions, categorize spending, set monthly budgets per category, and visualize trends with interactive charts powered by Recharts.\n\nThe app supports multi-currency with live exchange rates, recurring transaction schedules, CSV import from major banks, and export to PDF for tax preparation. All data is encrypted at rest and the app works fully offline as a PWA with service worker caching — changes sync when the connection is restored.\n\nBuilt as a learning project that evolved into a tool used daily by over 200 people. The entire codebase is open source and has received contributions from 15+ developers.',
      techStack: ['nextjs', 'react', 'typescript', 'tailwindcss', 'mongodb'],
      role: 'Solo Developer',
      url: 'https://finance-tracker.vercel.app',
      githubUrl: 'https://github.com/usmankhan/finance-tracker',
      screenshots: [
        {
          src: '/images/projects/finance-1.jpg',
          alt: 'Dashboard with spending overview',
        },
        {
          src: '/images/projects/finance-2.jpg',
          alt: 'Budget planner with category breakdown',
        },
      ],
      featured: false,
      startDate: '2024-04-01',
      endDate: '2024-07-01',
    },
    {
      title: 'Weather Forecast App',
      slug: 'weather-forecast-app',
      description:
        'A React Native weather app with location-based forecasts, animated weather icons, and severe weather alerts.',
      longDescription:
        'A polished weather application that delivers hyper-local forecasts with beautiful, hand-crafted weather animations. Features include current conditions, hourly and 7-day forecasts, radar maps, severe weather alerts with customizable notification thresholds, and support for saving multiple locations.\n\nThe app uses the device GPS for automatic location detection, fetches data from OpenWeatherMap and the National Weather Service, and renders condition-specific animated backgrounds (rain, snow, sunny, cloudy, thunderstorms) using React Native Skia for 60fps performance. The location search includes fuzzy matching and a recents list stored in AsyncStorage.\n\nAccessibility was a first-class concern: all weather data is communicated through both visual and VoiceOver-accessible text descriptions, and the color palette was chosen to remain distinguishable for common forms of color blindness.',
      techStack: ['react-native', 'typescript', 'javascript'],
      role: 'Solo Developer',
      url: null,
      githubUrl: 'https://github.com/usmankhan/weather-app',
      screenshots: [
        {
          src: '/images/projects/weather-1.jpg',
          alt: 'Current conditions with animated background',
        },
        { src: '/images/projects/weather-2.jpg', alt: '7-day forecast view' },
      ],
      featured: false,
      startDate: '2024-01-01',
      endDate: '2024-03-01',
    },
    {
      title: 'Portfolio Website',
      slug: 'portfolio-website',
      description:
        'My personal portfolio — a statically generated Next.js site with dark mode, a project showcase, and a contact form with server-side validation.',
      longDescription:
        "You're looking at it! This portfolio site is itself a project worth showcasing. Built with Next.js 16 and the App Router, it demonstrates modern React patterns like Server Components, Server Actions for the contact form, Incremental Static Regeneration for data-driven pages, and a class-based dark mode with zero flash of wrong theme.\n\nThe site uses Tailwind CSS v4 with a custom design token system defined entirely in CSS custom properties, Drizzle ORM with a Neon Serverless Postgres database for dynamic content, and progressive enhancement so the contact form works even without JavaScript. Every page scores 95+ on Lighthouse performance, accessibility, SEO, and best practices.\n\nThe entire architecture is designed for zero server costs at rest: all pages are statically generated at build time, and the database is on Neon's free tier. The only runtime cost is the contact form Server Action.",
      techStack: ['nextjs', 'react', 'typescript', 'tailwindcss', 'postgresql'],
      role: 'Solo Developer',
      url: 'https://usmankhan.pro',
      githubUrl: 'https://github.com/usmankhan/usmankportfolio',
      screenshots: [],
      featured: false,
      startDate: '2026-06-01',
      endDate: null, // ongoing
    },
    {
      title: 'Team Card',
      slug: 'team-card',
      description:
        'A digital benefits card for workplace and team members, with benefit details, QR verification, and a shared usage history.',
      longDescription:
        'Team Card is a digital benefits card for people who belong to a team or workplace. Members use it to see what benefits they have, show a QR card, and check their past uses. Employers and participating businesses use their own accounts to scan the card and confirm a benefit. It brings the card, benefit information, and usage record together, making it easier for everyone to know what is available and whether it was used.',
      techStack: [],
      role: null,
      url: null,
      githubUrl: null,
      screenshots: [
        {
          src: '/images/projects/TeamCard/teamcard1.jpg',
          alt: 'Team Card benefits platform interface, screenshot 1',
        },
        {
          src: '/images/projects/TeamCard/teamcard2.jpg',
          alt: 'Team Card benefits platform interface, screenshot 2',
        },
        {
          src: '/images/projects/TeamCard/teamcard3.jpg',
          alt: 'Team Card benefits platform interface, screenshot 3',
        },
      ],
      featured: false,
      startDate: '2026-10-01',
      endDate: null,
    },
  ];

  for (const project of sampleProjects) {
    await db.insert(projects).values(project);
    console.log(`  Inserted: ${project.title}`);
  }

  console.log(
    `\nSeeding complete! ${sampleProjects.length} projects inserted.`,
  );
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
