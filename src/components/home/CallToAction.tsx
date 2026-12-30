import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

import Button from "../ui/Button";
import Container from "../ui/Container";
import Section from "../ui/Section";

export default function CallToAction() {
  return (
    <Section className="bg-brand-navy text-white">
      <Container>
        <div className="mx-auto max-w-4xl text-center">
          <h2 className="text-3xl font-extrabold sm:text-4xl lg:text-5xl">
            Ready to teach, learn or grow with Medical Elites?
          </h2>

          <p className="mt-6 text-xl leading-8 text-slate-200">
            Join a connected platform for structured learning, professional assessment, AI-assisted teaching and health sciences commerce.
          </p>

          <div className="mt-10">
            <Link to="/register">
              <Button className="border-brand-gold bg-brand-gold text-brand-navy hover:bg-amber-300 hover:border-amber-300">
                Create Free Account
                <ArrowRight className="ml-2" size={20} />
              </Button>
            </Link>
          </div>
        </div>
      </Container>
    </Section>
  );
}