import {
  collection,
  doc,
  getDocs,
  getDoc,
  query,
  setDoc,
  where,
  orderBy, limit
} from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { db } from '../firebase-config';
import './Addappointment.css';
import emailjs from 'emailjs-com'; // Import emailjs

const Addappointment = () => {
  const [formData, setFormData] = useState({
    appointmentNumber: '',
    scheduleId: '',
    specialization: '',
    doctorName: '',
    nic: '',
    patientName: '',
    phone: '',
    appointmentDate: '',
    visitingTime: '',
    email: '',
    gender: '',
    bloodGroup: '',
    address: '',
  });

   // Function to generate the reference number based on existing patients
   const generateReferenceNo = async () => {
    try {
      const q = query(collection(db, 'Patients'), orderBy('referenceNo', 'desc'), limit(1));
      const querySnapshot = await getDocs(q);
      const totalPatients = querySnapshot.empty ? 0 : parseInt(querySnapshot.docs[0].data().referenceNo.split('-')[2]);
      const referenceNo = `REF-2024-${totalPatients + 1}`;
      return referenceNo;
    } catch (error) {
      console.error('Error generating reference number:', error);
      return '';
    }
  };

  const [specializations, setSpecializations] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [appointmentDates, setAppointmentDates] = useState([]);
  const [timeSlots, setTimeSlots] = useState([]);
  const [bloodGroups] = useState(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);
  const [genders] = useState(['Male', 'Female', 'Other']);

  // Handle input changes
  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === 'nic' && !/^\d{0,12}$/.test(value)) {
      return; // Allow only up to 12 digits
    }
    
    if (name === 'phone' && !/^\d{0,10}$/.test(value)) {
      return; // Allow only up to 10 digits
    }

    setFormData((prev) => ({ ...prev, [name]: value }));

    if (name === 'specialization') {
      fetchDoctorsBySpecialization(value);
      setFormData((prev) => ({
        ...prev,
        doctorName: '',
        appointmentDate: '',
        visitingTime: '',
        scheduleId: '',
      }));
      setAppointmentDates([]);
      setTimeSlots([]);
    } else if (name === 'doctorName') {
      fetchSchedulesByDoctor(value);
      setFormData((prev) => ({
        ...prev,
        appointmentDate: '',
        visitingTime: '',
        scheduleId: '',
      }));
      setAppointmentDates([]);
      setTimeSlots([]);
    } else if (name === 'appointmentDate') {
      fetchVisitingTimes(formData.doctorName, value);
      setFormData((prev) => ({
        ...prev,
        visitingTime: '',
        scheduleId: '',
      }));
    } else if (name === 'visitingTime') {
      const selectedTimeSlot = timeSlots.find(slot => slot.time === value);
      if (selectedTimeSlot) {
        setFormData((prev) => ({
          ...prev,
          scheduleId: selectedTimeSlot.scheduleId,
        }));
      } else {
        setFormData((prev) => ({
          ...prev,
          scheduleId: '',
        }));
      }
    }
  };

  const fetchDoctorsBySpecialization = async (specialization) => {
    try {
      const q = query(collection(db, 'Doctors'), where('specialization', '==', specialization));
      const querySnapshot = await getDocs(q);
      const doctorsList = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        doctorName: doc.data().doctorName,
      }));
      setDoctors(doctorsList);
    } catch (error) {
      console.error('Error fetching doctors: ', error);
    }
  };

  const fetchSchedulesByDoctor = async (doctorId) => {
    try {
      const schedulesRef = collection(db, 'schedule', doctorId, 'schedules');
      const querySnapshot = await getDocs(schedulesRef);
      const scheduleList = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        scheduleId: doc.data().scheduleId,
        appointmentDate: doc.data().appointmentDate,
        visitingTime: doc.data().visitingTime,
      }));

      const uniqueDates = [...new Set(scheduleList.map((schedule) => schedule.appointmentDate))];
      setAppointmentDates(uniqueDates);

      setTimeSlots([]);

      if (scheduleList.length === 1) {
        const selectedSchedule = scheduleList[0];
        setFormData((prev) => ({
          ...prev,
          scheduleId: selectedSchedule.scheduleId,
          appointmentDate: selectedSchedule.appointmentDate,
          visitingTime: selectedSchedule.visitingTime,
        }));
        setTimeSlots([{ id: selectedSchedule.id, time: selectedSchedule.visitingTime, scheduleId: selectedSchedule.scheduleId }]);
      }
    } catch (error) {
      console.error('Error fetching schedules: ', error);
    }
  };

  const fetchVisitingTimes = async (doctorId, selectedDate) => {
    try {
      const schedulesRef = collection(db, 'schedule', doctorId, 'schedules');
      const q = query(schedulesRef, where('appointmentDate', '==', selectedDate));
      const querySnapshot = await getDocs(q);
      const timeSlotsList = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        time: doc.data().visitingTime,
        scheduleId: doc.data().scheduleId,
      }));
      setTimeSlots(timeSlotsList);
    } catch (error) {
      console.error('Error fetching visiting times: ', error);
    }
  };

  const generateAppointmentNumber = async (doctorId, scheduleId) => {
    try {
      const appointmentsRef = collection(db, 'Appointments');
      const q = query(appointmentsRef, where('scheduleId', '==', scheduleId));
      const querySnapshot = await getDocs(q);

      const existingNumbers = querySnapshot.docs.map((doc) => {
        const idParts = doc.id.split('-');
        const numPart = idParts[idParts.length - 1];
        return parseInt(numPart, 10);
      });

      let newNumber = 1;
      while (existingNumbers.includes(newNumber)) {
        newNumber++;
      }

      const appointmentNumber = `${doctorId}-${scheduleId}-${String(newNumber).padStart(3, '0')}`;
      return appointmentNumber;
    } catch (error) {
      console.error('Error generating appointment number: ', error);
      return null;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const { doctorName, scheduleId, appointmentDate } = formData;
  
      if (!scheduleId) {
        alert('Please select a schedule.');
        return;
      }
  
      const appointmentNumber = await generateAppointmentNumber(doctorName, scheduleId);
      if (!appointmentNumber) {
        throw new Error('Failed to generate appointment number.');
      }
  
      const selectedDoctor = doctors.find((doc) => doc.id === doctorName);
      const doctorNameToSave = selectedDoctor ? selectedDoctor.doctorName : '';
  
      // Fetch the relevant schedule
      const scheduleRef = doc(db, 'schedule', doctorName, 'schedules', scheduleId);
      const scheduleSnapshot = await getDoc(scheduleRef);
  
      if (!scheduleSnapshot.exists()) {
        alert('Schedule not found.');
        return;
      }
  
      const scheduleData = scheduleSnapshot.data();
  
      // Check if the schedule is almost fully booked
      const [startHour, startMinutes, startPeriod] = parseTime(scheduleData.startTime);
      const [endHour, endMinutes, endPeriod] = parseTime(scheduleData.endTime);
  
      if (
        convertTo24HourFormat(startHour, startMinutes, startPeriod) >=
        convertTo24HourFormat(endHour, endMinutes, endPeriod)
      ) {
        alert('Sorry, cannot complete your appointment because this schedule is almost fully booked.');
        return;
      }
  
      // Increment startTime by 6 minutes
      const updatedStartTime = addMinutesToTime(startHour, startMinutes, startPeriod, 6);
  
      // Update the schedule's startTime
      await setDoc(
        scheduleRef,
        { startTime: updatedStartTime },
        { merge: true }
      );
  
      // Prepare the appointment data
      const appointmentData = {
        ...formData,
        appointmentDate,
        appointmentNumber,
        doctorName: doctorNameToSave,
        appointmentTime: updatedStartTime, // Add appointmentTime to data
        doctorId: selectedDoctor ? selectedDoctor.id : '',
      };
  
      // Save the appointment
      await setDoc(doc(db, 'Appointments', appointmentNumber), appointmentData);

      // Prepare the dynamic email body
    const emailBody = {
      patientName: appointmentData.patientName,
      doctorName: doctorNameToSave,
      specialization: appointmentData.specialization,
      appointmentDate,
      updatedStartTime,
      user: appointmentData.email,
    };

    // Send email using EmailJS
    const emailParams = {
      service_id: 'service_i9ex7wq', // Replace with your service ID from EmailJS
      template_id: 'template_ag587il', // Replace with your template ID from EmailJS
      user_id: 'A91oWWrbRwEuHxKhD', // Replace with your user ID from EmailJS
      template_params: emailBody,
    };

    // Send the email
    emailjs.send(emailParams.service_id, emailParams.template_id, emailParams.template_params, emailParams.user_id)
      .then((response) => {
        console.log('Email sent successfully:', response);
        alert('Appointment successfully added and confirmation email sent!');
      })
      .catch((error) => {
        console.error('Failed to send email:', error);
        alert('Failed to send confirmation email. Please try again.');
      });
  
      alert('Appointment successfully added!');
      setFormData({
        appointmentNumber: '',
        scheduleId: '',
        specialization: '',
        doctorName: '',
        nic: '',
        patientName: '',
        phone: '',
        appointmentDate: '',
        visitingTime: '',
        email: '',
        gender: '',
        bloodGroup: '',
        address: '',
      });
    } catch (error) {
      console.error('Error adding appointment: ', error);
      alert('Failed to add appointment. Please try again.');
    }
  };
  
  // Helper functions
  const parseTime = (timeString) => {
    const [time, period] = timeString.split(' ');
    const [hours, minutes] = time.split(':').map(Number);
    return [hours, minutes, period];
  };
  
  const convertTo24HourFormat = (hours, minutes, period) => {
    if (period === 'PM' && hours < 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
  };
  
  const addMinutesToTime = (hours, minutes, period, increment) => {
    let totalMinutes = convertTo24HourFormat(hours, minutes, period) + increment;
  
    // Adjust for 24-hour clock
    if (totalMinutes >= 1440) totalMinutes -= 1440;
  
    const updatedHours = Math.floor(totalMinutes / 60) % 24;
    const updatedMinutes = totalMinutes % 60;
    const updatedPeriod = updatedHours >= 12 ? 'PM' : 'AM';
  
    const finalHours = updatedHours % 12 || 12;
    return `${String(finalHours).padStart(2, '0')}:${String(updatedMinutes).padStart(2, '0')} ${updatedPeriod}`;
  };
  

  useEffect(() => {
    const fetchSpecializations = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, 'Doctors'));
        const specializationsSet = new Set();
        querySnapshot.forEach((doc) => specializationsSet.add(doc.data().specialization));
        setSpecializations([...specializationsSet]);
      } catch (error) {
        console.error('Error fetching specializations: ', error);
      }
    };
    fetchSpecializations();
  }, []);

  return (
    <div className="add-appointment">
      <h2>Add Appointment</h2>
      <form onSubmit={handleSubmit}>
        {/* Appointment Number */}
        <label>Appointment Number</label>
        <input type="text" value={formData.appointmentNumber} readOnly />

        {/* Schedule ID */}
        <label>Schedule ID</label>
        <input type="text" value={formData.scheduleId} readOnly />

        {/* Specialization */}
        <label>Specialization</label>
        <select name="specialization" value={formData.specialization} onChange={handleChange}>
          <option value="">Select Specialization</option>
          {specializations.map((spec, index) => (
            <option key={index} value={spec}>
              {spec}
            </option>
          ))}
        </select>

        {/* Doctor Name */}
        <label>Doctor Name</label>
        <select name="doctorName" value={formData.doctorName} onChange={handleChange}>
          <option value="">Select Doctor</option>
          {doctors.map((doctor, index) => (
            <option key={index} value={doctor.id}>
              {doctor.doctorName}
            </option>
          ))}
        </select>

        {/* Appointment Date */}
        <label>Appointment Date</label>
        <select name="appointmentDate" value={formData.appointmentDate} onChange={handleChange}>
          <option value="">Select Date</option>
          {appointmentDates.map((date, index) => (
            <option key={index} value={date}>
              {date}
            </option>
          ))}
        </select>

        {/* Visiting Time */}
        <label>Visiting Time</label>
        <select name="visitingTime" value={formData.visitingTime} onChange={handleChange}>
          <option value="">Select Time</option>
          {timeSlots.map((slot, index) => (
            <option key={index} value={slot.time}>
              {slot.time}
            </option>
          ))}
        </select>

        {/* NIC */}
        <label>NIC</label>
        <input
          type="text"
          name="nic"
          value={formData.nic}
          onChange={handleChange}
          maxLength="12"
          required
        />

        {/* Patient Name */}
        <label>Patient Name</label>
        <input
          type="text"
          name="patientName"
          value={formData.patientName}
          onChange={handleChange}
          required
        />

        {/* Phone */}
        <label>Phone</label>
        <input
          type="text"
          name="phone"
          value={formData.phone}
          onChange={handleChange}
          maxLength="10"
          required
        />

        {/* Email */}
        <label>Email</label>
        <input
          type="email"
          name="email"
          value={formData.email}
          onChange={handleChange}
          required
        />

        {/* Gender */}
        <label>Gender</label>
        <select name="gender" value={formData.gender} onChange={handleChange}>
          <option value="">Select Gender</option>
          {genders.map((gender, index) => (
            <option key={index} value={gender}>
              {gender}
            </option>
          ))}
        </select>

        {/* Blood Group */}
        <label>Blood Group</label>
        <select name="bloodGroup" value={formData.bloodGroup} onChange={handleChange}>
          <option value="">Select Blood Group</option>
          {bloodGroups.map((group, index) => (
            <option key={index} value={group}>
              {group}
            </option>
          ))}
        </select>

        {/* Address */}
        <label>Address</label>
        <textarea
          name="address"
          value={formData.address}
          onChange={handleChange}
          required
        ></textarea>

        <button type="submit">Add Appointment</button>
      </form>
    </div>
  );
};

export default Addappointment;
