import styles from "./LoadingPage.module.css";

export default function LoadingPage() {
  return (
    <div className={styles.page}>
      <div className={styles.spinner} />
    </div>
  );
}
