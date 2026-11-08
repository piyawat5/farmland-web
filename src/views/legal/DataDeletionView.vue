<script setup lang="ts">
import AuthShell from '@/components/AuthShell.vue'
import ShopContact from '@/components/ShopContact.vue'
</script>

<template>
  <AuthShell wide>
    <article class="fd-legal">
      <h1>วิธีขอลบข้อมูล</h1>
      <p>คุณขอให้ลบบัญชีและข้อมูลทั้งหมดได้ทุกเมื่อ รวมถึงข้อมูลที่ได้มาจากการเข้าด้วย Facebook, Google หรือ LINE</p>

      <h2>ขั้นตอน</h2>
      <ol>
        <li>ส่งข้อความถึงแอดมินตามช่องทางด้านล่าง เขียนว่า <b>"ขอลบบัญชี"</b> พร้อมอีเมลหรือชื่อที่ใช้เข้าระบบ</li>
        <li>แอดมินจะยืนยันว่าเป็นเจ้าของบัญชีจริง แล้วลบบัญชี ข้อมูลฟาร์ม รูปภาพ และสลิปทั้งหมดภายใน 30 วัน</li>
        <li>เมื่อลบเสร็จ เราจะแจ้งกลับทางช่องทางเดิม</li>
      </ol>

      <h2>ถ้าเข้าด้วย Facebook</h2>
      <p>ยกเลิกการเชื่อมต่อได้เองที่ Facebook → การตั้งค่าและความเป็นส่วนตัว → การตั้งค่า → แอปและเว็บไซต์ → เลือกระบบจัดการปู → ลบ (การทำแบบนี้หยุดการเชื่อมต่อ แต่ข้อมูลในระบบเราจะถูกลบเมื่อคุณแจ้งตามขั้นตอนด้านบน)</p>

      <h2>ช่องทางติดต่อ</h2>
      <ShopContact />
    </article>
  </AuthShell>
</template>

<style scoped>
.fd-legal h1 {
  font-size: 1.6rem;
  margin: 0 0 0.5rem;
}
.fd-legal h2 {
  font-size: 1.2rem;
  margin: 1.5rem 0 0.5rem;
}
.fd-legal p,
.fd-legal li {
  line-height: 1.7;
}
</style>
