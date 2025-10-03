# Shal Phyoke Admin

This is the admin dashboard for Shal Phyoke, a meal subscription service. It is used to manage subscribers, subscription plans, weekly menus, and orders.

## Tech Stack

- **Frontend Framework:** [React](https://react.dev/)
- **Build Tool:** [Vite](https://vitejs.dev/)
- **Styling:** [Tailwind CSS](https://tailwindcss.com/), [DaisyUI](https://daisyui.com/)
- **Routing:** [TanStack Router](https://tanstack.com/router)
- **State Management:** [Zustand](https://zustand-demo.pmnd.rs/)
- **Form Handling:** [React Hook Form](https://react-hook-form.com/), [Zod](https://zod.dev/)
- **Backend (as a service):** [Supabase](https://supabase.com/)
- **AI:** [Google Gemini](https://ai.google.dev/)
- **Icons:** [Lucide React](https://lucide.dev/guide/packages/lucide-react)

## File Structure

```
/
├── public/
│   └── vite.svg
└── src/
    ├── App.jsx
    ├── constants.js
    ├── index.css
    ├── main.jsx
    ├── router.jsx
    ├── assets/
    │   └── react.svg
    ├── components/
    │   ├── Sidebar.jsx
    │   ├── common/
    │   ├── SubscriberOrders/
    │   ├── Subscribers/
    │   └── WeeklyMenu/
    ├── pages/
    │   ├── AllMenu.jsx
    │   ├── ArchivedOrders.jsx
    │   ├── Home.jsx
    │   ├── MenuStatusManagement.jsx
    │   ├── RegularMenu.jsx
    │   ├── SubscriberOrder.jsx
    │   ├── Subscribers.jsx
    │   ├── SubscriptionPlans.jsx
    │   └── WeeklyMenu.jsx
    ├── services/
    │   ├── GeminiService.js
    │   └── supabase.js
    ├── stores/
    │   ├── menuStore.js
    │   ├── regularMenuStore.js
    │   ├── subscriberOrderStore.js
    │   ├── useMenuStatusStore.js
    │   ├── useSubscriberStore.js
    │   ├── useSubscriptionPlanStore.js
    │   └── weeklyMenuStore.js
    ├── utils/
    │   ├── formatDateRange.js
    │   └── getDayInfo.js
    └── validations/
        ├── menuSchema.js
        ├── regularMenuSchema.js
        ├── subscriberOrderSchema.js
        └── subscriberSchema.js
```

## Getting Started

1.  **Clone the repository:**

    ```bash
    git clone https://github.com/your-username/shal-phyoke-admin.git
    ```

2.  **Install dependencies:**

    ```bash
    npm install
    ```

3.  **Set up environment variables:**

    Create a `.env` file in the root of the project and add the following environment variables:

    ```
    VITE_SUPABASE_URL=your-supabase-url
    VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
    VITE_GEMINI_API_KEY=your-gemini-api-key
    ```

4.  **Run the development server:**

    ```bash
    npm run dev
    ```

## Available Scripts

- `npm run dev`: Starts the development server.
- `npm run build`: Builds the application for production.
- `npm run lint`: Lints the codebase using ESLint.
- `npm run preview`: Starts a local server to preview the production build.

## Linting

This project uses [ESLint](https://eslint.org/) for linting. The configuration can be found in `eslint.config.js`.

To run the linter, use:

```bash
npm run lint
```

## Building for Production

To build the application for production, use:

```bash
npm run build
```

This will create a `dist` directory with the production-ready files.