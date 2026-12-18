import { useState, useEffect } from 'react';
import { Joyride, STATUS } from 'react-joyride';

const AppTour = () => {
  const [run, setRun] = useState(false);

  useEffect(() => {
    const hasSeenTour = localStorage.getItem('hasSeenTour');
    if (!hasSeenTour) {
      localStorage.setItem('hasSeenTour', 'true');
      setTimeout(() => setRun(true), 1000);
    }
  }, []);

  const steps = [
    {
      target: 'body',
      content: (
        <div>
          <h2 style={{ marginBottom: '0.5rem' }}>Welcome to PharmaSys! 🎉</h2>
          <p>Let's take a quick 1-minute tour to see how to use your new medical store software.</p>
        </div>
      ),
      placement: 'center',
    },
    {
      target: '#tour-dashboard',
      content: 'This is your Dashboard. It shows your True Net Profit, total sales, and low stock alerts at a glance.',
      placement: 'right',
    },
    {
      target: '#tour-inventory',
      content: 'Here you can add medicines manually or IMPORT thousands of medicines instantly using an Excel (CSV) file!',
      placement: 'right',
    },
    {
      target: '#tour-billing',
      content: 'This is the heart of the app! Go here to generate GST invoices, share them directly on WhatsApp, or print bills.',
      placement: 'right',
    },
    {
      target: '#tour-theme',
      content: 'Working late night? Click here to switch the entire software to a beautiful Dark Mode to protect your eyes. 🌙',
      placement: 'right',
    }
  ];

  const handleJoyrideCallback = (data) => {
    const { status } = data;
    const finishedStatuses = [STATUS.FINISHED, STATUS.SKIPPED];

    if (finishedStatuses.includes(status) || data.action === 'close') {
      setRun(false);
      localStorage.setItem('hasSeenTour', 'true');
    }
  };

  return (
    <Joyride
      callback={handleJoyrideCallback}
      continuous
      hideCloseButton
      run={run}
      scrollToFirstStep
      showProgress
      showSkipButton
      steps={steps}
      styles={{
        options: {
          primaryColor: '#3b82f6',
          zIndex: 10000,
        },
        tooltip: {
          fontFamily: 'Inter, system-ui, sans-serif',
          borderRadius: '12px',
        },
        buttonNext: {
          borderRadius: '6px',
        },
        buttonBack: {
          color: '#64748b'
        }
      }}
    />
  );
};

export default AppTour;
