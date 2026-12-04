import { useForm } from 'react-hook-form';
import { useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowUpRight } from 'lucide-react';
import { useSubmitQuery } from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { CompanyBrand } from '@/components/company-brand';
import { portfolio as companies } from '@/content/portfolio';

const schema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(120, 'Please keep your name under 120 characters.'),
  email: z.string().trim().email('Please enter a valid email address.').max(254, 'Please keep your email under 254 characters.'),
  company: z.string().max(160).optional(),
  message: z.string().trim().min(10, 'Please write at least ten characters.').max(5000, 'Please keep your message under 5,000 characters.'),
});
type Enquiry = z.infer<typeof schema>;
const legal = [{url:'/company-information',name:'Company Information'},{url:'/privacy',name:'Privacy Policy'},{url:'/terms',name:'Website Terms'}];

function CompanyCard({company}:{company:(typeof companies)[number]}) {
  const headingId='product-'+company.slug;
  return <article className="gi-card" aria-labelledby={headingId} data-testid={'card-project-'+company.slug}>
    <div className="gi-card-brand">
      <span className={'gi-logo-panel gi-logo-panel--'+company.slug}><img src={import.meta.env.BASE_URL+'brand-assets/'+company.logo} alt="" loading="lazy" decoding="async" /></span>
      <h3 id={headingId}>{company.name}</h3>
    </div>
    <p>{company.description}</p>
    <div className="gi-card-link">
      {company.url ? <a href={company.url} target="_blank" rel="noopener noreferrer" data-testid={'link-project-'+company.slug}>Visit {company.name} website <ArrowUpRight size={17} aria-hidden="true"/><span className="sr-only"> (opens in a new tab)</span></a> : <span data-testid="text-hidden-gems-status">Hidden Gems website coming soon</span>}
    </div>
  </article>;
}

type Status = {kind:'idle'}|{kind:'pending'}|{kind:'success'}|{kind:'error';message:string}|{kind:'conflict'};
const fingerprint=(v:Enquiry)=>JSON.stringify([v.name.trim(),v.email.trim().toLowerCase(),(v.company??'').trim(),v.message.trim()]);
function describeError(err:unknown):{message:string;ambiguous:boolean;conflict?:boolean}{
  const e=err as {status?:unknown;headers?:unknown}|null;
  const status=typeof e?.status==='number'?e.status:undefined;
  if(status===400)return {message:'Some details could not be accepted. Please check each field and try again.',ambiguous:false};
  if(status===409)return {message:'',ambiguous:true,conflict:true};
  if(status===429){
    const h=e?.headers instanceof Headers?e.headers.get('retry-after'):null;
    const secs=h&&/^\d+$/.test(h.trim())?Number(h):null;
    const wait=secs!=null?(secs<=60?`about ${Math.max(secs,1)} second${secs===1?'':'s'}`:`about ${Math.ceil(secs/60)} minutes`):'a few minutes';
    return {message:`Too many attempts. Please wait ${wait} and try again. Your message remains in the form.`,ambiguous:false};
  }
  if(status===503)return {message:'Enquiries are temporarily unavailable. Please try again later. Your message remains in the form.',ambiguous:true};
  if(status!==undefined&&status<500)return {message:'Your enquiry could not be sent. Please check your details and try again.',ambiguous:false};
  return {message:'We could not confirm your enquiry was sent. Retrying is safe and will not create a duplicate. Your message remains in the form.',ambiguous:true};
}

export default function Home(){
  const submit=useSubmitQuery();
  const submissionKey=useRef<string | null>(null);
  const keyPayload=useRef<Enquiry | null>(null);
  const [status,setStatus]=useState<Status>({kind:'idle'});
  const form=useForm<Enquiry>({resolver:zodResolver(schema),defaultValues:{name:'',email:'',company:'',message:''}});
  const send=(values:Enquiry)=>{
    const website=(document.getElementById('enquiry-website') as HTMLInputElement | null)?.value ?? '';
    setStatus({kind:'pending'});
    submit.mutate({data:{...values,idempotencyKey:submissionKey.current!,website}},{
      onSuccess:()=>{form.reset({name:'',email:'',company:'',message:''});submissionKey.current=null;keyPayload.current=null;setStatus({kind:'success'});},
      onError:(err)=>{
        const d=describeError(err);
        if(d.conflict){setStatus({kind:'conflict'});return;}
        if(!d.ambiguous){submissionKey.current=null;keyPayload.current=null;}
        setStatus({kind:'error',message:d.message});
      }
    });
  };
  const onSubmit=(values:Enquiry)=>{
    if(submit.isPending)return;
    if(submissionKey.current&&keyPayload.current&&fingerprint(keyPayload.current)!==fingerprint(values)){setStatus({kind:'conflict'});return;}
    if(!submissionKey.current){submissionKey.current=crypto.randomUUID();keyPayload.current={...values};}
    send(values);
  };
  const restorePrevious=()=>{if(keyPayload.current){form.reset({...keyPayload.current},{keepDefaultValues:true});setStatus({kind:'idle'});}};
  const sendAsNew=()=>{form.handleSubmit(v=>{submissionKey.current=crypto.randomUUID();keyPayload.current={...v};send(v);})();};
  return <div className="gi-page">
    <a className="gi-skip" href="#main">Skip to content</a>
    <header className="gi-header"><div className="gi-wrap gi-header-inner"><CompanyBrand /></div></header>
    <main id="main" tabIndex={-1}>
      <section className="gi-wrap gi-hero">
        <h1 data-testid="text-tagline">Learning from the past.<br/>Improving the future.</h1>
        <p data-testid="text-description">We build practical software shaped by experience, knowledge and progress.</p>
      </section>
      <section className="gi-wrap gi-section" aria-labelledby="companies-heading">
        <h2 id="companies-heading">Our portfolio</h2>
        <div className="gi-grid">{companies.map(c=><CompanyCard key={c.slug} company={c}/>)}</div>
      </section>
      <section className="gi-wrap gi-section gi-contact" aria-labelledby="contact-heading">
        <div><h2 id="contact-heading">Contact us</h2><p>Have a question or want to learn more? Send us a message and we'll get back to you.</p></div>
        <Form {...form}><form className="gi-form" noValidate aria-busy={submit.isPending} onSubmit={form.handleSubmit(onSubmit)}>
          <div hidden aria-hidden="true"><label htmlFor="enquiry-website">Website<input id="enquiry-website" name="website" type="text" autoComplete="off" tabIndex={-1}/></label></div>
          <div className="gi-form-row">
            <FormField control={form.control} name="name" render={({field})=><FormItem><FormLabel>Name</FormLabel><FormControl><Input {...field} autoComplete="name" maxLength={120} placeholder="Your name" data-testid="input-name"/></FormControl><FormMessage/></FormItem>}/>
            <FormField control={form.control} name="email" render={({field})=><FormItem><FormLabel>Email</FormLabel><FormControl><Input {...field} type="email" autoComplete="email" maxLength={254} placeholder="Your email" data-testid="input-email"/></FormControl><FormMessage/></FormItem>}/>
          </div>
          <FormField control={form.control} name="message" render={({field})=><FormItem><FormLabel>Message</FormLabel><FormControl><Textarea {...field} rows={3} maxLength={5000} placeholder="Your message" data-testid="input-message"/></FormControl><FormMessage/></FormItem>}/>
          <div className="gi-form-actions">
            <Button className="gi-gold-button" type="submit" disabled={submit.isPending} data-testid="button-submit">{submit.isPending?'Sending…':'Send enquiry'}</Button>
            <div className="gi-status-region" role="status" aria-live="polite" data-testid="status-enquiry">
              {status.kind==='pending'&&<p className="gi-status">Sending your enquiry…</p>}
              {status.kind==='success'&&<p className="gi-status gi-status--ok">Enquiry sent. Thank you, we have received your message.</p>}
              {status.kind==='error'&&<p className="gi-status gi-status--error">{status.message}</p>}
            </div>
          </div>
          {status.kind==='conflict'&&<div className="gi-conflict" role="alert" data-testid="status-enquiry-conflict">
            <p>Your earlier attempt may already have been received, and the details have changed since. To avoid a duplicate, you can restore and retry the earlier details, or deliberately send the edited version as a separate enquiry.</p>
            <div className="gi-conflict-actions">
              <button type="button" onClick={restorePrevious} data-testid="button-restore-enquiry">Restore earlier details</button>
              <button type="button" onClick={sendAsNew} disabled={submit.isPending} data-testid="button-send-new-enquiry">Send edited version separately</button>
            </div>
          </div>}
        </form></Form>
      </section>
    </main>
    <footer className="gi-footer"><div className="gi-wrap">
      <div className="gi-about"><h2>About Generational Intelligence</h2><p>An Irish software company building useful products shaped by real experience.</p></div>
      <div className="gi-footer-bottom"><nav aria-label="Legal information"><ul className="gi-legal">{legal.map(l=><li key={l.url}><a href={l.url} data-testid={'link-footer'+l.url.replace('/','-')}>{l.name}</a></li>)}</ul></nav><p className="gi-legal-line"><span>Generational Intelligence Limited</span><span>CRO 797252</span><span>© {new Date().getFullYear()}</span></p></div>
    </div></footer>
  </div>;
}
