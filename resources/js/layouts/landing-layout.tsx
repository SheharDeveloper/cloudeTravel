import { Link, Head, usePage } from '@inertiajs/react';
import { ReactNode, useState, useEffect } from 'react';
import { contactInfoService } from '@/services/contactInfoService';
import { logoConfig, LOGO_PATH, footerLogoConfig } from '@/config/logo';
import { useCurrentUrl } from '@/hooks/use-current-url';

interface Props {
    children: ReactNode;
}

const mobileResponsiveStyles = `
    @media (max-width: 768px) {
        html, body {
            width: 100%;
            overflow-x: hidden;
        }

        .landing-navbar {
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            padding: 0 16px !important;
            height: 82px !important;
            min-height: 82px !important;
            flex-wrap: nowrap !important;
        }

        .landing-topbar {
            padding: 7px 12px !important;
            justify-content: center !important;
            gap: 14px !important;
            font-size: 12px !important;
        }

        .navbar-logo {
            display: flex !important;
            align-items: center !important;
            min-width: auto !important;
            flex-shrink: 0 !important;
            margin-right: auto !important;
        }

        .navbar-logo img {
            width: auto !important;
            max-width: 170px !important;
            height: 64px !important;
            object-fit: contain !important;
        }

        .navbar-menu {
            display: none !important;
        }

        .navbar-cta {
            display: none !important;
        }

        .navbar-hamburger {
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            width: 44px !important;
            height: 44px !important;
            min-width: 44px !important;
            padding: 0 !important;
            margin: 0 !important;
            margin-left: auto !important;
            background: none !important;
            border: none !important;
            cursor: pointer !important;
            color: #333 !important;
            font-size: 20px !important;
        }

        .mobile-menu {
            width: 100%;
            max-height: 0;
            overflow: hidden;
            transition: max-height 0.3s ease;
        }

        .mobile-menu.open {
            max-height: 500px;
        }

        .mobile-menu ul {
            display: flex;
            flex-direction: column;
            gap: 10px;
            padding: 15px 0;
        }

        .landing-footer {
            padding: 30px 15px !important;
        }

        .footer-grid {
            grid-template-columns: 1fr !important;
            gap: 20px !important;
        }

        .footer-bottom {
            flex-direction: column !important;
            gap: 15px !important;
            text-align: center !important;
        }

        .landing-footer {
            padding: 20px !important;
        }

        .landing-footer h4 {
            font-size: 12px !important;
            margin-bottom: 10px !important;
        }

        .landing-footer p,
        .landing-footer li,
        .landing-footer a {
            font-size: 11px !important;
        }

        .landing-footer ul {
            margin: 0 !important;
            padding: 0 !important;
        }

        .landing-footer img {
            width: 50px !important;
            height: 50px !important;
        }
    }

    @media (min-width: 769px) {
        .navbar-hamburger {
            display: none !important;
        }

        .mobile-menu {
            display: none !important;
        }

        .landing-footer h4 {
            font-size: 12px !important;
        }

        .landing-footer p,
        .landing-footer li,
        .landing-footer a {
            font-size: 11px !important;
        }
    }
`;


/**
 * Landing layout with header, footer and content area
 */
export default function LandingLayout({ children }: Props) {
    const { isCurrentUrl } = useCurrentUrl();
    const isVisaActive = isCurrentUrl('/visa-requirements') || isCurrentUrl('/visa-services');
    const { documents: propsDocuments } = usePage().props as any;
    const [openDropdown, setOpenDropdown] = useState<string | null>(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [contactInfo, setContactInfo] = useState<any>(null);
    const [isMobile, setIsMobile] = useState(false);
    const [documents, setDocuments] = useState<any[]>(propsDocuments || []);

    useEffect(() => {
        loadContactInfo();

        // Detect mobile screen size
        const checkMobile = () => {
            setIsMobile(window.innerWidth <= 768);
        };

        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);

    useEffect(() => {
        if (propsDocuments) {
            setDocuments(propsDocuments);
        }
    }, [propsDocuments]);

    const loadContactInfo = async () => {
        const data = await contactInfoService.get();
        setContactInfo(data);
    };

    // Header: the phone and WhatsApp numbers from Contact Info (WhatsApp falls back to the phone)
    const phoneNumber: string = (contactInfo?.phone || '').trim();
    const whatsappNumber: string = (contactInfo?.whatsapp || contactInfo?.phone || '').trim();
    const telHref = phoneNumber ? `tel:${phoneNumber.replace(/[^\d+]/g, '')}` : '';
    const whatsappDigits = whatsappNumber.replace(/\D/g, '');
    const whatsappHref = whatsappDigits ? `https://wa.me/${whatsappDigits}` : 'https://wa.me/message/W5DBNURIYOKOF1';

    const otherServices = [
        'New Indian Passport',
        'Passport Renewal',
        'Indian Passport Surrender',
        'New OCI',
        'OCI Update',
        'PAN Card service',
    ];
    return (
        <>
            <Head>
                <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css" />
            </Head>
            <style>{mobileResponsiveStyles}</style>
            <div style={{ fontFamily: "'Open Sans', sans-serif", background: '#fff', color: '#333', fontSize: '13px', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
            {/* TOP BAR: phone and WhatsApp numbers (Contact Info) */}
            {(phoneNumber || whatsappDigits) && (
                <div className="landing-topbar" style={{ background: '#0f2a47', color: '#fff', padding: '9px 40px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '24px', fontSize: '14px', flexWrap: 'wrap' }}>
                    {phoneNumber && (
                        <a href={telHref} style={{ color: '#fff', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '7px', whiteSpace: 'nowrap' }}>
                            <i className="fa fa-phone" style={{ fontSize: '13px' }}></i>
                            Call: {phoneNumber}
                        </a>
                    )}
                    {whatsappDigits && (
                        <a href={whatsappHref} target="_blank" rel="noopener noreferrer" style={{ color: '#fff', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '7px', whiteSpace: 'nowrap' }}>
                            <i className="fab fa-whatsapp" style={{ color: '#25D366', fontSize: '16px' }}></i>
                            WhatsApp: {whatsappNumber}
                        </a>
                    )}
                </div>
            )}

            {/* NAVBAR */}
            <nav className="landing-navbar" style={{ background: '#FFFFFF', padding: '0 40px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: '104px', borderBottom: '1px solid #f0f0f0', boxShadow: '0 2px 8px rgba(0,0,0,.06)' }}>
                <Link className="navbar-logo" href="/" style={{ display: 'flex', alignItems: 'center', gap: '8px', textDecoration: 'none', minWidth: isMobile ? '60px' : '120px' }}>
                    <img src={contactInfo?.logo || LOGO_PATH} alt={logoConfig.alt} style={{ height: isMobile ? 64 : 92, width: 'auto', maxWidth: isMobile ? 170 : 300, objectFit: 'contain' }} />
                </Link>

                {/* Hamburger Button */}
                <button
                    className="navbar-hamburger"
                    onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                    style={{ background: 'none', border: 'none', color: '#333', fontSize: '20px', cursor: 'pointer', padding: '8px', marginLeft: 'auto' }}
                >
                    <i className={`fa ${mobileMenuOpen ? 'fa-times' : 'fa-bars'}`}></i>
                </button>

                <ul className="navbar-menu" style={{ display: 'flex', alignItems: 'center', gap: '28px', listStyle: 'none', margin: 0, padding: 0, flex: 1, justifyContent: 'flex-end' }}>
                    {/* HOME - Active state indicator: orange color + underline when on home page */}
                    <li><Link href="/" style={{ color: isCurrentUrl('/') ? '#0499ff' : '#333', fontSize: '14px', fontWeight: isCurrentUrl('/') ? 600 : 500, textDecoration: 'none', borderBottom: isCurrentUrl('/') ? '3px solid #0499ff' : 'none', paddingBottom: '5px', transition: 'all 0.3s' }} onMouseEnter={(e) => !isCurrentUrl('/') && (e.currentTarget.style.color = '#0499ff')} onMouseLeave={(e) => !isCurrentUrl('/') && (e.currentTarget.style.color = '#333')}>Home</Link></li>

                    {/* Visa Services Link */}
                    <li><Link href="/visa-requirements" style={{ color: isVisaActive ? '#0499ff' : '#333', fontSize: '14px', fontWeight: isVisaActive ? 600 : 500, textDecoration: 'none', borderBottom: isVisaActive ? '3px solid #0499ff' : 'none', paddingBottom: '5px', transition: 'all 0.3s' }} onMouseEnter={(e) => !isVisaActive && (e.currentTarget.style.color = '#0499ff')} onMouseLeave={(e) => !isVisaActive && (e.currentTarget.style.color = '#333')}>Visa Services</Link></li>

                    {/* Other Services Dropdown */}
                    {/* <li
                        style={{ position: 'relative' }}
                        onMouseEnter={() => setOpenDropdown('other')}
                        onMouseLeave={() => setOpenDropdown(null)}
                    >
                        <button
                            onClick={() => setOpenDropdown(openDropdown === 'other' ? null : 'other')}
                            style={{ background: 'none', border: 'none', color: '#333', fontSize: '14px', fontWeight: 500, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', padding: 0, transition: 'color 0.3s' }}
                            onMouseEnter={(e) => e.currentTarget.style.color = '#0499ff'}
                            onMouseLeave={(e) => e.currentTarget.style.color = '#333'}
                        >
                            Other Services <i className="fa fa-chevron-down" style={{ fontSize: '10px' }}></i>
                        </button>
                        {openDropdown === 'other' && (
                            <div style={{ position: 'absolute', top: '100%', left: 0, background: '#fff', minWidth: '200px', borderRadius: '6px', marginTop: '8px', boxShadow: '0 4px 16px rgba(0,0,0,.12)', zIndex: 1000, border: '1px solid #f0f0f0' }}>
                                {otherServices.map((service) => (
                                    <a
                                        key={service}
                                        href="#"
                                        style={{ display: 'block', padding: '12px 15px', color: '#333', textDecoration: 'none', fontSize: '13px', borderBottom: '1px solid #f5f5f5', transition: 'background 0.3s' }}
                                        onMouseEnter={(e) => (e.currentTarget.style.background = '#f9f9f9')}
                                        onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                                    >
                                        {service}
                                    </a>
                                ))}
                            </div>
                        )}
                    </li> */}

                    {/* ABOUT US - Active state indicator: orange color + underline when on about-us page */}
                    <li><Link href="/about-us" style={{ color: isCurrentUrl('/about-us') ? '#0499ff' : '#333', fontSize: '14px', fontWeight: isCurrentUrl('/about-us') ? 600 : 500, textDecoration: 'none', borderBottom: isCurrentUrl('/about-us') ? '3px solid #0499ff' : 'none', paddingBottom: '5px', transition: 'all 0.3s' }} onMouseEnter={(e) => !isCurrentUrl('/about-us') && (e.currentTarget.style.color = '#0499ff')} onMouseLeave={(e) => !isCurrentUrl('/about-us') && (e.currentTarget.style.color = '#333')}>About Us</Link></li>

                    {/* CONTACT US - Active state indicator: orange color + underline when on contact-us page */}
                    <li><Link href="/contact-us" style={{ color: isCurrentUrl('/contact-us') ? '#0499ff' : '#333', fontSize: '14px', fontWeight: isCurrentUrl('/contact-us') ? 600 : 500, textDecoration: 'none', borderBottom: isCurrentUrl('/contact-us') ? '3px solid #0499ff' : 'none', paddingBottom: '5px', transition: 'all 0.3s' }} onMouseEnter={(e) => !isCurrentUrl('/contact-us') && (e.currentTarget.style.color = '#ff6b35')} onMouseLeave={(e) => !isCurrentUrl('/contact-us') && (e.currentTarget.style.color = '#333')}>Contact Us</Link></li>
                </ul>
            </nav>

            {/* MOBILE MENU */}
            <div className={`mobile-menu ${mobileMenuOpen ? 'open' : ''}`} style={{ background: '#fff', borderTop: '1px solid #f0f0f0' }}>
                <ul style={{ display: 'flex', flexDirection: 'column', gap: '10px', listStyle: 'none', margin: 0, padding: '15px 15px', textAlign: 'center' }}>
                    {/* HOME - Active state in mobile menu */}
                    <li><Link href="/" style={{ color: isCurrentUrl('/') ? '#ff6b35' : '#333', fontSize: '14px', fontWeight: isCurrentUrl('/') ? 600 : 500, textDecoration: 'none' }}>Home</Link></li>

                    {/* ABOUT US - Active state in mobile menu */}
                    <li><Link href="/about-us" style={{ color: isCurrentUrl('/about-us') ? '#ff6b35' : '#333', fontSize: '14px', fontWeight: isCurrentUrl('/about-us') ? 600 : 500, textDecoration: 'none' }}>About Us</Link></li>

                    {/* CONTACT US - Active state in mobile menu */}
                    <li><Link href="/contact-us" style={{ color: isCurrentUrl('/contact-us') ? '#ff6b35' : '#333', fontSize: '14px', fontWeight: isCurrentUrl('/contact-us') ? 600 : 500, textDecoration: 'none' }}>Contact Us</Link></li>

                </ul>
            </div>

            {/* CONTENT */}
            <main style={{ flex: 1 }}>
                {children}
            </main>

            {/* WhatsApp Float */}
            <a href={whatsappHref} target="_blank" rel="noopener noreferrer" style={{ position: 'fixed', right: '18px', bottom: '80px', width: '44px', height: '44px', background: '#25D366', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '22px', zIndex: 999, boxShadow: '0 3px 12px rgba(0,0,0,.25)', textDecoration: 'none' }}>
                <i className="fab fa-whatsapp"></i>
            </a>

            {/* FOOTER */}
            <footer className="landing-footer" style={{ background: '#f0f0f0', color: '#000', padding: '30px', marginTop: '40px', borderTop: '1px solid #e0e0e0' }}>
                <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
                    <div className="footer-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '30px', marginBottom: '30px' }}>
                        {/* Contact Info - Detailed. Nothing renders here at
                            all until this agency has set its own — no
                            fallback to the superadmin's address/phone/email. */}
                        {(contactInfo?.address || contactInfo?.phone || contactInfo?.email) && (
                            <div>
                                <h4 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '15px', color: '#000000' }}>Contact Info</h4>
                                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                                    {contactInfo?.address && (
                                        <li style={{ marginBottom: '10px', fontSize: '14px', color: '#333333' }}>
                                            <i className="fa fa-map-pin" style={{ color: '#000000', marginRight: '8px' }}></i>
                                            <strong>Address:</strong><br />
                                            <span style={{ marginLeft: '20px', display: 'block' }}>{contactInfo.address}</span>
                                        </li>
                                    )}
                                    {contactInfo?.phone && (
                                        <li style={{ marginBottom: '10px', fontSize: '12px', color: '#333333' }}>
                                            <i className="fa fa-phone" style={{ color: '#000000', marginRight: '8px' }}></i>
                                            <strong>Phone:</strong><br />
                                            <a href={`tel:${contactInfo.phone}`} style={{ color: '#333333', textDecoration: 'none', marginLeft: '20px', display: 'block' }}>{contactInfo.phone}</a>
                                        </li>
                                    )}
                                    {contactInfo?.email && (
                                        <li style={{ fontSize: '12px', color: '#333333' }}>
                                            <i className="fa fa-envelope" style={{ color: '#000000', marginRight: '8px' }}></i>
                                            <strong>Email:</strong><br />
                                            <a href={`mailto:${contactInfo.email}`} style={{ color: '#333333', textDecoration: 'none', marginLeft: '20px', display: 'block' }}>{contactInfo.email}</a>
                                        </li>
                                    )}
                                </ul>
                            </div>
                        )}

                        {/* Quick Links */}
                        <div>
                            <h4 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '15px', color: '#000000' }}>Quick Links</h4>
                            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                                <li style={{ marginBottom: '8px' }}><a href="/visa-requirements" style={{ color: '#333333', textDecoration: 'none', fontSize: '12px' }}>Visa Services</a></li>
                                <li style={{ marginBottom: '8px' }}><a href="/contact-us" style={{ color: '#333333', textDecoration: 'none', fontSize: '12px' }}>Contact Us</a></li>
                                <li><a href="/about-us" style={{ color: '#333333', textDecoration: 'none', fontSize: '12px' }}>About Us</a></li>
                            </ul>
                        </div>

                        {/* Documents */}
                        <div>
                            <h4 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '15px', color: '#000000' }}>Documents</h4>
                            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                                {documents.length > 0 ? (
                                    documents.map((doc: any, index) => (
                                        <li key={doc.id || index} style={{ marginBottom: '8px', fontSize: '11px' }}>
                                            <a
                                                href={doc.display_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                style={{ color: '#333333', textDecoration: 'none' }}
                                            >
                                                <i className="fa fa-file-pdf" style={{ marginRight: '6px' }}></i>{doc.title}
                                            </a>
                                        </li>
                                    ))
                                ) : (
                                    <li style={{ fontSize: '11px', color: '#999999' }}>No documents available</li>
                                )}
                            </ul>
                        </div>
                    </div>

                    {/* Footer Bottom */}
                    <div className="footer-bottom" style={{ borderTop: '1px solid #e0e0e0', paddingTop: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <p style={{ fontSize: '11px', color: '#333333', margin: 0 }}>© 2026 CloudTravel. All rights reserved.</p>
                        <div style={{ display: 'flex', gap: '15px' }}>
                            <a href="#" style={{ fontSize: '11px', color: '#333333', textDecoration: 'none' }}>Privacy Policy</a>
                            <a href="#" style={{ fontSize: '11px', color: '#333333', textDecoration: 'none' }}>Terms & Conditions</a>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
        </>
    );
}
