import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ConfirmProvider } from "@/components/ConfirmDialog";
import ScrollToTop from "@/components/ScrollToTop";
import PixelPageView from "@/components/PixelPageView";
import OcultarArranque from "@/components/OcultarArranque";
import AvisoCiudad from "@/components/AvisoCiudad";
import LoadingScreen from "@/components/LoadingScreen";
import ErrorBoundary from "@/components/ErrorBoundary";
import Index from "./pages/Index";

// Páginas secundarias: code-splitting para que NO entren en el bundle inicial
// de la home. Así la landing (y sus eventos) arranca con mucho menos JS.
const NotFound = lazy(() => import("./pages/NotFound"));
// Maqueta del rediseño de la home (sólo para verla; la home sigue siendo Index).
const HomeNueva = lazy(() => import("./pages/HomeNueva"));
const Evento = lazy(() => import("./pages/Evento"));
const MapaEvento = lazy(() => import("./pages/MapaEvento"));
const Register = lazy(() => import("./pages/Register"));
const Login = lazy(() => import("./pages/Login"));
const Admin = lazy(() => import("./pages/Admin"));
const Profile = lazy(() => import("./pages/Profile"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const Terms = lazy(() => import("./pages/Terms"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Votacion = lazy(() => import("./pages/Votacion"));
const Sorteo = lazy(() => import("./pages/Sorteo"));
const Fotos = lazy(() => import("./pages/Fotos"));
const Pedido = lazy(() => import("./pages/Pedido"));
const Entrada = lazy(() => import("./pages/Entrada"));
const MisPedidos = lazy(() => import("./pages/MisPedidos"));
const Baja = lazy(() => import("./pages/Baja"));

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    {/* Levanta el telón de index.html en cuanto React pintó. Va arriba de todo
        y fuera de los providers: no depende de sesión, tema ni ruta. */}
    <OcultarArranque />
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <ScrollToTop />
        {/* Un PageView por pantalla para el píxel de Meta (ver src/lib/pixel.ts). */}
        <PixelPageView />
        <ThemeProvider>
        <AuthProvider>
          <ConfirmProvider>
          <ErrorBoundary>
          <Suspense fallback={<LoadingScreen />}>
            <Routes>
              <Route path="/" element={<Index />} />
              {/* La página de una fecha. El tramo tiene que coincidir con
                  RUTA_EVENTO (src/lib/rutas.ts), que es de donde lo saca el
                  plugin que hornea el HTML de cada evento. */}
              <Route path="/evento/:slug" element={<Evento />} />
              {/* El mapa 3D con dirección propia, para anuncios e historias.
                  Ver src/pages/MapaEvento.tsx. */}
              <Route path="/evento/:slug/mapa" element={<MapaEvento />} />
              {/* La fiesta aparte (Expo Fiesta): misma página, sin tema. Ver
                  src/lib/fiestasAparte.ts. */}
              <Route path="/expofiesta" element={<Evento />} />
              <Route path="/registro" element={<Register />} />
              <Route path="/login" element={<Login />} />
              <Route path="/recuperar" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route path="/perfil" element={<Profile />} />
              <Route path="/admin" element={<Admin />} />
              {/* Votación de disfraces (v35). */}
              <Route path="/votacion" element={<Votacion />} />
              {/* Con varias votaciones a la vez, cada una tiene su página (v36). */}
              <Route path="/votacion/:clave" element={<Votacion />} />
              {/* Sorteos entre compradores (v58). */}
              <Route path="/sorteo" element={<Sorteo />} />
              <Route path="/sorteo/:clave" element={<Sorteo />} />
              {/* Álbum de fotos de un evento (v37). */}
              <Route path="/fotos/:slug" element={<Fotos />} />
              {/* "Mi pedido" (v43): el cliente ve en qué está su compra. */}
              <Route path="/pedido/:codigo" element={<Pedido />} />
              <Route path="/entrada/:codigo" element={<Entrada />} />
              {/* La lista, a la que lleva "Mis pedidos" del menú (v44). */}
              <Route path="/pedidos" element={<MisPedidos />} />
              <Route path="/baja" element={<Baja />} />
              <Route path="/terminos" element={<Terms />} />
              <Route path="/privacidad" element={<Privacy />} />
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="/nueva" element={<HomeNueva />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
          </ErrorBoundary>
          <AvisoCiudad />
          </ConfirmProvider>
        </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
