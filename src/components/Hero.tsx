import styles from "./Hero.module.scss";

export default function Hero() {
  return (
    <section className={styles.hero}>
      <h1>Everything in stock, in one place</h1>
      <p>Browse, search and manage your product inventory.</p>
    </section>
  );
}
