import "./globals.css";
import ExtensionErrorGuard from "@/components/ExtensionErrorGuard";
import { AppProvider } from "@/lib/appContext";

export const metadata = {
  title: "PatientOS — Clinical Intelligence Workspace",
  description: "Patient-scoped clinical intelligence platform converting consultations and lab reports into structured health records.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full bg-slate-100 text-slate-900 font-sans antialiased">
        <ExtensionErrorGuard />
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
