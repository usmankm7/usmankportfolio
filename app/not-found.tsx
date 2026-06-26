import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";

export default function NotFound() {
  return (
    <Container>
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center py-20">
        <span className="text-8xl font-bold text-accent/20 select-none">
          404
        </span>
        <h1 className="text-2xl font-bold text-foreground mt-2">
          Page not found
        </h1>
        <p className="text-muted-foreground mt-3 max-w-sm text-balance">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
        <Button href="/" variant="primary" size="lg" className="mt-8">
          Go Home
        </Button>
      </div>
    </Container>
  );
}
