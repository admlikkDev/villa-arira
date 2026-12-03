import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRoutes } from "react-router-dom";
import useFetch from "./hooks/useFetch";
import Homepage from "./views/Homepage";
import GalleryPage from "./views/GalleryPage";
import ContactPage from "./views/ContactPage";
import PublicLayout from "./views/layouts/PublicLayout";
import Login from "./views/Authentication/Login";
import Register from "./views/Authentication/Register";
import Index from "./views/Admin/HeroSection/Index";
import FaqIndex from "./views/Admin/FaqSection/Index";
import GalleryIndex from "./views/Admin/Gallery/Index";
import TestimonyIndex from "./views/Admin/Testimony/Index";
import ApplicationIndex from "./views/Admin/Application/Index";
import PackageIndex from "./views/Admin/Package/Index";
import PackageListIndex from "./views/Admin/Package/List";
import SpecificationIndex from "./views/Admin/Specification/Index";
import FacilityIndex from "./views/Admin/Facility/Index";
import AddonIndex from "./views/Admin/Addon/Index";
import AddonListIndex from "./views/Admin/Addon/List";
import LogoIndex from "./views/Admin/Logo/Index";
import ImageSpecification from "./views/Admin/Specification/Image";
import PricelistIndex from "./views/Admin/Pricelist/Index";
import RentalOptionIndex from "./views/Admin/RentalOption/Index";
import WisataIndex from "./views/Admin/Wisata/Index";
import WisataListIndex from "./views/Admin/Wisata/List";
import MessageIndex from "./views/Admin/Message/Index";
import ReasonIndex from "./views/Admin/Reason/Index";
import WhatsappTemplateIndex from "./views/Admin/WhatsappTemplate/Index";
import UserIndex from "./views/Admin/User/Index";
import BookingPage from "./views/BookingPage";
import RentalDetailPage from "./views/RentalDetailPage";
import SeasonIndex from "./views/Admin/Season/Index";
import AdminRentalPrices from "./views/layouts/AdminRentalPrices";
import BookingAddonPage from "./components/BookingAddonPage";
import BookingResultPage from "./views/BookingResultPage";
import MyBookingsPage from "./views/MyBookingPage";
import NotFoundPage from "./views/NotFoundPage";
import AdminBookingsIndex from "./views/Admin/Bookings/Index";
import WeddingPage from "./views/WeddingPage";
import RuleIndex from "./views/Admin/Rule/Index";
import EventBookingIndex from "./views/Admin/Bookings/EventBooking";
import EventRequestIndex from "./views/Admin/Bookings/RequestEventBooking";
import AdminPanelLayout from "./views/layouts/AdminPanelLayout";
import VouchersIndex from "./views/Admin/Vouchers/VouchersIndex";
import TipeVillaDetailPage from "./views/RentalDetailPage";
import BookingDetailPage from "./views/BookingDetailPage";
import PaymentsIndex from "./views/Admin/Payments/Index";
import WeddingGalleryIndex from "./views/Admin/WeddingGallery/Index";
import AdminBookingDetail from "./views/Admin/Bookings/IndexDetail";
import EventBookingDetail from "./views/Admin/Bookings/EventBookingDetail";
import EventRequestDetail from "./views/Admin/Bookings/RequestEventDetail";

export default function App() {
  const { get } = useFetch();
  const { data } = useQuery({
    queryKey: ["application-settings"],
    queryFn: async () => {
      const resp = await get("application");
      if (!resp.status) throw new Error(resp.error);
      return resp.data;
    },
    staleTime: 1000 * 60 * 5,
  });

  {
    useEffect(() => {
      const clientKey = import.meta.env.VITE_MIDTRANS_CLIENT_KEY;
      const scriptId = "midtrans-snap-script";

      if (!document.getElementById(scriptId)) {
        const script = document.createElement("script");
        script.id = scriptId;
        script.src = "https://app.sandbox.midtrans.com/snap/snap.js";
        script.setAttribute("data-client-key", clientKey);
        document.body.appendChild(script);
      }
    }, []);
  }

  useEffect(() => {
    if (data) {
      const appData = Array.isArray(data?.data)
        ? data.data[0]
        : data?.data || data;

      if (appData) {
        if (appData.title) {
          document.title = appData.title;
        }

        if (appData.logo) {
          let link = document.querySelector("link[rel~='icon']");
          if (!link) {
            link = document.createElement("link");
            link.rel = "icon";
            document.head.appendChild(link);
          }
          link.href = appData.logo;
        }
      }
    }
  }, [data]);

  return useRoutes([
    {
      path: "/login",
      element: <Login />,
    },
    {
      path: "/register",
      element: <Register />,
    },
    {
      element: <PublicLayout />,
      children: [
        {
          path: "/",
          element: <Homepage />,
        },
        {
          path: "/booking",
          element: <BookingPage />,
        },
        {
          path: "/booking/addon",
          element: <BookingAddonPage />,
        },
        {
          path: "/gallery",
          element: <GalleryPage />,
        },
        {
          path: "/contact",
          element: <ContactPage />,
        },
        {
          path: "/tipe-villa/:id",
          element: <TipeVillaDetailPage />,
        },
        {
          path: "/booking/success",
          element: <BookingResultPage variant="success" />,
        },
        {
          path: "/booking/pending",
          element: <BookingResultPage variant="pending" />,
        },
        {
          path: "/booking/failed",
          element: <BookingResultPage variant="failed" />,
        },
        {
          path: "/riwayat-pesanan",
          element: <MyBookingsPage />,
        },
        {
          path: "/riwayat-pesanan/:type/:id",
          element: <BookingDetailPage />,
        },
        {
          path: "/wedding",
          element: <WeddingPage />,
        },
        {
          path: "*",
          element: <NotFoundPage />,
        },
      ],
    },
    {
      element: <AdminPanelLayout />,
      children: [
        // admin panel
        {
          path: "/admin/hero-section",
          element: <Index />,
        },
        {
          path: "/admin/faq-section",
          element: <FaqIndex />,
        },
        {
          path: "/admin/gallery",
          element: <GalleryIndex />,
        },
        {
          path: "/admin/testimony",
          element: <TestimonyIndex />,
        },
        {
          path: "/admin/application",
          element: <ApplicationIndex />,
        },
        {
          path: "/admin/package",
          element: <PackageIndex />,
        },
        {
          path: "/admin/package/:idParam",
          element: <PackageListIndex />,
        },
        {
          path: "/admin/specification",
          element: <SpecificationIndex />,
        },
        {
          path: "/admin/facility",
          element: <FacilityIndex />,
        },
        {
          path: "/admin/addon",
          element: <AddonIndex />,
        },
        {
          path: "/admin/logo",
          element: <LogoIndex />,
        },
        {
          path: "/admin/specification/image",
          element: <ImageSpecification />,
        },
        {
          path: "/admin/pricelist",
          element: <PricelistIndex />,
        },
        {
          path: "/admin/addon/:idParam",
          element: <AddonListIndex />,
        },
        {
          path: "/admin/rental-options",
          element: <RentalOptionIndex />,
        },
        {
          path: "/admin/wisata-terdekat",
          element: <WisataIndex />,
        },
        {
          path: "/admin/wisata-terdekat/:idParam",
          element: <WisataListIndex />,
        },
        {
          path: "/admin/messages",
          element: <MessageIndex />,
        },
        {
          path: "/admin/reasons",
          element: <ReasonIndex />,
        },
        {
          path: "/admin/whatsapp-template",
          element: <WhatsappTemplateIndex />,
        },
        {
          path: "/admin/users",
          element: <UserIndex />,
        },
        {
          path: "/admin/seasons",
          element: <SeasonIndex />,
        },
        {
          path: "/admin/rental-options/:id",
          element: <AdminRentalPrices />,
        },
        {
          path: "/admin/bookings",
          element: <AdminBookingsIndex />,
        },
        {
          path: "/admin/bookings/:id",
          element: <AdminBookingDetail />,
        },
        {
          path: "/admin/event-bookings",
          element: <EventBookingIndex />,
        },
        {
          path: "/admin/event-bookings/:id",
          element: <EventBookingDetail />,
        },
        {
          path: "/admin/request-event-bookings",
          element: <EventRequestIndex />,
        },
        {
          path: "/admin/request-event-bookings/:id",
          element: <EventRequestDetail />,
        },
        {
          path: "/admin/rules",
          element: <RuleIndex />,
        },
        {
          path: "/admin/vouchers",
          element: <VouchersIndex />,
        },
        {
          path: "/admin/payments",
          element: <PaymentsIndex />,
        },
        {
          path: "/admin/wedding-gallery",
          element: <WeddingGalleryIndex />,
        },
      ],
    },
  ]);
}
