import { CompanyBrand } from '@/components/company-brand';
export default function LegalPage({kind}:{kind:'company'|'privacy'|'terms'}){
  const pages={
    company:{title:'Company Information',items:[]},
    privacy:{title:'Privacy Policy',items:['Generational Intelligence Limited, CRO 797252, operates this website. This notice describes the enquiry handling implemented on this site; it is general information, not legal advice.','The contact form collects your name, email address and message so that our team can respond to your enquiry. The enquiry API also accepts an optional company field. Please do not include sensitive personal information.','Enquiries are stored in the application’s PostgreSQL database with a submission time. The application then attempts to send the enquiry details to the configured team mailbox through Google Gmail using Replit’s connector service. A delivery error can occur after a database record has been saved.','The website is hosted on Replit. Its application request logs record request identifiers, methods, URL paths and response status codes; operational errors may also be logged. The site loads fonts from Google Fonts, which requires your browser to contact Google’s font services.','The application does not implement an automatic deletion period for stored enquiries. This notice does not specify a retention deadline, database hosting location or international-transfer safeguards.','For privacy questions or requests relating to your personal information, you can use the homepage contact form. Applicable data protection law may give you rights to access, correction, erasure, restriction, objection and portability, and to complain to a data protection supervisory authority. The availability of these rights depends on the circumstances.']},
    terms:{title:'Website Terms',items:['This website provides general information about Generational Intelligence Limited, CRO 797252, and the software companies Angaro, GatherWell, CARMA and Hidden Gems. These terms provide general information and are not legal advice.','Descriptions on this website do not establish that a product or feature is available. Hidden Gems is listed as Website coming soon. Visit each linked product website for its own information and any separate terms.','The enquiry form allows you to send a message to our team. Sending an enquiry does not itself create a contract or guarantee a response time. Please provide accurate contact details and do not submit unlawful content or sensitive personal information.','External product links open other websites. This page describes the corporate website only, not the terms or privacy practices of those separate services.','These statements do not limit any rights you have under applicable law.']}
  } as const;
  const page=pages[kind];
  return <div className="gi-page"><header className="gi-header"><div className="gi-wrap gi-header-inner"><a href="/" aria-label="Return to homepage"><CompanyBrand/></a></div></header>
    <main className={`gi-wrap${kind==='company'?' gi-company-information':''}`} style={{maxWidth:800,minHeight:'60vh',paddingBlock:40}}><a href="/" style={{textDecoration:'underline'}}>← Back to homepage</a><h1 style={{fontSize:34,fontWeight:800,marginTop:20}}>{page.title}</h1>{kind==='company'?<>
      <section aria-labelledby="legal-identity">
        <h2 id="legal-identity">Legal identity</h2>
        <p>Generational Intelligence Limited is an Irish private limited company.</p>
        <dl>
          <dt>Companies Registration Office number</dt><dd>797252</dd>
          <dt>Corporate website</dt><dd><a href="https://www.generational-intelligence.com">https://www.generational-intelligence.com</a></dd>
        </dl>
        <p>This is the corporate website of Generational Intelligence Limited.</p>
      </section>
      <section aria-labelledby="nature-of-business">
        <h2 id="nature-of-business">Nature of business</h2>
        <p>Generational Intelligence Limited undertakes the research, design and development of proprietary software and digital platforms, with the intention of commercialising them.</p>
      </section>
      <section aria-labelledby="commercial-model">
        <h2 id="commercial-model">Intended commercial model</h2>
        <p>The intended commercial model includes software subscriptions, platform access fees and related digital services, as applicable. This describes planned commercial activity, not current revenue, sales or paying customers.</p>
      </section>
      <section aria-labelledby="software-platforms">
        <h2 id="software-platforms">Software and digital platforms</h2>
        <h3>Angaro</h3>
        <p>A platform in development for logistics, delivery and fleet operations, with intended route planning and dispatch capabilities.</p>
        <p><a href="https://angaro.ie" target="_blank" rel="noopener noreferrer">Visit Angaro website (opens in a new tab)</a></p>
        <h3>GatherWell</h3>
        <p>Workplace service management in development for operators coordinating catering, events and recurring services, with an intended future marketplace direction.</p>
        <p><a href="https://gatherwell.ie" target="_blank" rel="noopener noreferrer">Visit GatherWell website (opens in a new tab)</a></p>
        <h3>CARMA</h3>
        <p>A platform intended to support vehicle information, maintenance history and trust between owners, service providers and buyers.</p>
        <p><a href="https://carmavintel.eu" target="_blank" rel="noopener noreferrer">Visit CARMA website (opens in a new tab)</a></p>
        <h3>Hidden Gems</h3>
        <p>An intended local community discovery platform and noticeboard for events, activities, places and neighbourhood information.</p>
        <p>Website coming soon.</p>
      </section>
      <section aria-labelledby="product-availability">
        <h2 id="product-availability">Availability and enquiries</h2>
        <p>Product descriptions explain intended purpose and capabilities; they do not confirm current availability. Visit the linked product websites for current information.</p>
        <p>For company enquiries, use the <a href="/#contact-heading">contact form on the homepage</a>.</p>
      </section>
    </>:page.items.map((t,i)=><p key={i} style={{marginTop:16}}>{t}</p>)}</main>
    <footer className="gi-footer"><div className="gi-wrap gi-footer-bottom">Generational Intelligence Limited · CRO 797252 · © {new Date().getFullYear()}</div></footer>
  </div>;
}
