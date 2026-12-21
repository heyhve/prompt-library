# AI Prompt Library

A full-stack web application where users can share and discover AI prompts for various models like ChatGPT, Claude, and Gemini.

## Features

- Google OAuth authentication
- Browse and search prompts
- Create, edit, and delete your own prompts
- Upvote and favorite prompts
- Admin dashboard for content moderation
- Mobile-responsive design
- Copy prompts to clipboard
- Filter prompts by category and model type

## Tech Stack

- Frontend: React with TypeScript
- UI Framework: Material-UI
- State Management: React Query
- Backend: Firebase
  - Authentication
  - Firestore Database
  - Storage

## Prerequisites

- Node.js (v14 or higher)
- npm or yarn
- Firebase account and project
- Google OAuth credentials

## Setup

1. Clone the repository:
```bash
git clone https://github.com/yourusername/ai-prompt-library.git
cd ai-prompt-library
```

2. Install dependencies:
```bash
npm install
```

3. Create a Firebase project and enable:
   - Authentication (Google sign-in)
   - Firestore Database
   - Storage

4. Create a `.env` file in the root directory with your Firebase configuration:
```env
VITE_FIREBASE_API_KEY=your-api-key-here
VITE_FIREBASE_AUTH_DOMAIN=your-auth-domain-here
VITE_FIREBASE_PROJECT_ID=your-project-id-here
VITE_FIREBASE_STORAGE_BUCKET=your-storage-bucket-here
VITE_FIREBASE_MESSAGING_SENDER_ID=your-messaging-sender-id-here
VITE_FIREBASE_APP_ID=your-app-id-here
VITE_FIREBASE_MEASUREMENT_ID=your-measurement-id-here
VITE_ADSENSE_CLIENT_ID=your-adsense-client-id-here
```

5. Start the development server:
```bash
npm run dev
```

## Project Structure

```
src/
├── components/     # Reusable UI components
├── contexts/      # React contexts (auth, etc.)
├── pages/         # Page components
├── types/         # TypeScript type definitions
├── config/        # Configuration files
└── theme.ts       # Material-UI theme configuration
```

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

- [Material-UI](https://mui.com/) for the UI components
- [Firebase](https://firebase.google.com/) for the backend services
- [React Query](https://tanstack.com/query/latest) for data fetching and caching # prompt-library

## Production hosting

Pull requests and pushes to main and cleanup-performance run checks without production settings.
After merging the workflow into main, configure GitHub Actions secrets for
each required VITE_ name in .env.example using the existing **public client** settings.
Vite embeds these values in browser JavaScript. Never provide an admin,
service-role or personal key. The Firebase service account belongs only in
FIREBASE_SERVICE_ACCOUNT_PROMPT_LIBRARY_60332 for the deployment step.

To publish, select Actions → Build and publish Prompt Lab → Run workflow
on main. The runner builds dist/ and publishes only the prompt-lab-app
Hosting target. Never commit dist/ or local environment files.

## Security checks

Pull requests run the Firebase emulator tests with a demo project and no deployment credentials.
Production releases are manual. Deploying Hosting does not publish Firebase security rules.
Compare the active rules with the reviewed files before publishing Firestore or Storage rules.
Use supabase/audit.sql to review the active policies and bucket flags before applying the SQL migration.

For App Check, register the web app with reCAPTCHA Enterprise in Firebase and add its
public site key as the Actions repository **variable** VITE_RECAPTCHA_ENTERPRISE_SITE_KEY.
Deploy and review token metrics before enabling enforcement. Keep local development
and previews separate from production. Never put a server key in a VITE_ variable.
