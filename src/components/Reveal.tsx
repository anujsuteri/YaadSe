import { useRef, type ReactNode } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';

export const YAADSE_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  amount?: number;
}

export function ScrollReveal({
  children,
  className = '',
  delay = 0,
  y = 18,
  amount = 0.08,
}: ScrollRevealProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount }}
      transition={{ duration: 0.52, delay, ease: YAADSE_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface StaggerGroupProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  stagger?: number;
  amount?: number;
}

export function StaggerGroup({
  children,
  className = '',
  delay = 0.04,
  stagger = 0.065,
  amount = 0.06,
}: StaggerGroupProps) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            delayChildren: delay,
            staggerChildren: stagger,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface StaggerItemProps {
  children: ReactNode;
  className?: string;
  y?: number;
}

export function StaggerItem({
  children,
  className = '',
  y = 16,
}: StaggerItemProps) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.48, ease: YAADSE_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface ParallaxFloatProps {
  children: ReactNode;
  className?: string;
  offset?: number;
  rotateOffset?: number;
}

export function ParallaxFloat({
  children,
  className = '',
  offset = 24,
  rotateOffset = 0,
}: ParallaxFloatProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const y = useTransform(scrollYProgress, [0, 1], [-offset, offset]);
  const rotate = useTransform(scrollYProgress, [0, 1], [-rotateOffset, rotateOffset]);

  return (
    <div ref={ref} className={className}>
      <motion.div style={rotateOffset ? { y, rotate } : { y }}>
        {children}
      </motion.div>
    </div>
  );
}
