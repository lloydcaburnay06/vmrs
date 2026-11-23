import { useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { apiBasePrefix } from '../config'
import headerImg from '../assets/header.png'

export type TripTicketData = {
  reservation_no: string
  date?: string
  start_at?: string
  driver_name: string | null
  vehicle_code: string
  vehicle_name: string
  passengers_count?: number | null
  passenger_names?: string[]
  requester_name?: string
  destination: string | null
  purpose: string
  check_out_at?: string | null
  check_in_at?: string | null
  start_odometer_km?: string | number | null
  end_odometer_km?: string | number | null
  distance_km?: string | number | null
  fuel_used_liters?: string | number | null
  remarks?: string | null
}

type TripTicketModalProps = {
  open: boolean
  onClose: () => void
  data: TripTicketData | null
}

function TripTicketModal({ open, onClose, data }: TripTicketModalProps) {
  const isPrintingRef = useRef(false)

  // Format date for the upper-right Date field
  const displayDate = useMemo(() => {
    if (!data) return ''
    const rawDate = data.check_out_at ?? data.start_at ?? data.date
    if (!rawDate) {
      return ''
    }
    try {
      const parsed = new Date(rawDate)
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        })
      }
    } catch {
      // ignore
    }
    return rawDate.slice(0, 10)
  }, [data?.check_out_at, data?.start_at, data?.date])

  // Format departure time if checked out
  const departureTimeDisplay = useMemo(() => {
    if (!data?.check_out_at) {
      return ''
    }
    try {
      const parsed = new Date(data.check_out_at)
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      }
    } catch {
      // ignore
    }
    return data.check_out_at.slice(11, 16)
  }, [data?.check_out_at])

  // Format arrival back at MRH if checked in
  const checkInTimeDisplay = useMemo(() => {
    if (!data?.check_in_at) {
      return ''
    }
    try {
      const parsed = new Date(data.check_in_at)
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      }
    } catch {
      // ignore
    }
    return data.check_in_at.slice(11, 16)
  }, [data?.check_in_at])

  // Prepare list of passengers with individual signature slots (capped at a maximum of 6)
  const passengerList = useMemo(() => {
    if (!data) return []
    const names = (data.passenger_names ?? []).filter((name) => name && name.trim() !== '')
    if (names.length > 0) {
      return names.slice(0, 6)
    }
    if (data.requester_name && data.requester_name.trim() !== '') {
      return [data.requester_name.trim()]
    }
    return []
  }, [data?.passenger_names, data?.requester_name])

  // Exactly 6 signature slots (2 rows of 3), capping at maximum 6 passengers
  const passengerSlots = useMemo(() => {
    const slots: string[] = passengerList.slice(0, 6)
    while (slots.length < 6) {
      slots.push('')
    }
    return slots.slice(0, 6)
  }, [passengerList])

  // Text representation for the "Authorized Passenger" metadata row
  const authorizedPassengerSummary = useMemo(() => {
    if (!data) return ''
    if (passengerList.length > 0) {
      return passengerList.join(', ')
    }
    if (data.passengers_count && data.passengers_count > 0) {
      return `${data.passengers_count} Authorized Passenger(s)`
    }
    return ''
  }, [passengerList, data?.passengers_count])

  // Starting odometer display
  const startOdometerDisplay = useMemo(() => {
    if (!data) return ''
    if (data.start_odometer_km !== null && data.start_odometer_km !== undefined && data.start_odometer_km !== '') {
      const num = Number(data.start_odometer_km)
      return Number.isNaN(num) ? String(data.start_odometer_km) : num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    }
    return ''
  }, [data?.start_odometer_km])

  // Ending odometer display
  const endOdometerDisplay = useMemo(() => {
    if (!data) return ''
    if (data.end_odometer_km !== null && data.end_odometer_km !== undefined && data.end_odometer_km !== '') {
      const num = Number(data.end_odometer_km)
      return Number.isNaN(num) ? String(data.end_odometer_km) : num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    }
    return ''
  }, [data?.end_odometer_km])

  // Distance travelled display
  const distanceTravelledDisplay = useMemo(() => {
    if (!data) return ''
    if (data.distance_km !== null && data.distance_km !== undefined && data.distance_km !== '') {
      const num = Number(data.distance_km)
      return Number.isNaN(num) ? String(data.distance_km) : num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    }
    return ''
  }, [data?.distance_km])

  // Fuel consumed display
  const fuelConsumedDisplay = useMemo(() => {
    if (!data) return ''
    if (data.fuel_used_liters !== null && data.fuel_used_liters !== undefined && data.fuel_used_liters !== '') {
      const num = Number(data.fuel_used_liters)
      return Number.isNaN(num) ? String(data.fuel_used_liters) : num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    }
    return ''
  }, [data?.fuel_used_liters])

  // EARLY RETURN CAN SAFELY OCCUR ONLY AFTER ALL HOOKS
  if (!open || !data) {
    return null
  }

  const handlePrint = () => {
    if (isPrintingRef.current) {
      return
    }
    isPrintingRef.current = true
    setTimeout(() => {
      isPrintingRef.current = false
    }, 2500)

    const ticketElem = document.getElementById('printable-trip-ticket')
    if (!ticketElem) {
      window.print()
      return
    }

    // Always recreate an isolated hidden iframe for printing to avoid stale state or multiple print events
    const existingIframe = document.getElementById('print-trip-ticket-iframe')
    if (existingIframe) {
      existingIframe.remove()
    }
    const iframe = document.createElement('iframe')
    iframe.id = 'print-trip-ticket-iframe'
    iframe.style.position = 'fixed'
    iframe.style.top = '-9999px'
    iframe.style.left = '-9999px'
    iframe.style.width = '1px'
    iframe.style.height = '1px'
    iframe.style.border = '0'
    iframe.style.opacity = '0'
    iframe.style.pointerEvents = 'none'
    document.body.appendChild(iframe)

    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document
    if (!iframeDoc) {
      window.print()
      return
    }

    // Collect existing stylesheets and font definitions
    const styleTags = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map((el) => el.outerHTML)
      .join('\n')

    const baseOrigin = window.location.origin
    const basePath = window.location.pathname

    iframeDoc.open()
    iframeDoc.write(`<!DOCTYPE html>
<html>
  <head>
    <title>Driver's Trip Ticket - ${data.reservation_no}</title>
    <meta charset="utf-8" />
    <base href="${baseOrigin}${basePath}">
    ${styleTags}
    <style>
      @page {
        size: A4 portrait;
        margin: 0;
      }
      *, *::before, *::after {
        box-sizing: border-box;
      }
      html, body {
        background: #ffffff !important;
        color: #000000 !important;
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        height: 100% !important;
        overflow: hidden !important;
        font-family: "Times New Roman", Times, serif, Arial, sans-serif !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      #printable-trip-ticket {
        display: block !important;
        position: relative !important;
        width: 100% !important;
        margin: 0 !important;
        padding-top: 0 !important;
        padding-bottom: 16mm !important;
        padding-left: 10mm !important;
        padding-right: 10mm !important;
        background: #ffffff !important;
        color: #000000 !important;
        font-size: 11px !important;
        line-height: 1.25 !important;
        box-sizing: border-box !important;
        page-break-after: avoid !important;
        break-after: avoid !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
      #printable-trip-ticket-content {
        margin-top: 0 !important;
        padding-top: 0 !important;
      }
      #printable-trip-ticket-footer {
        position: fixed !important;
        bottom: 5mm !important;
        left: 10mm !important;
        right: 10mm !important;
        width: calc(100% - 20mm) !important;
        padding-top: 4px !important;
        border-top: 1px solid #000000 !important;
        background: #ffffff !important;
        font-family: "Courier New", Courier, monospace !important;
        font-weight: 600 !important;
        font-size: 10px !important;
        display: flex !important;
        justify-content: space-between !important;
        align-items: center !important;
        box-sizing: border-box !important;
        z-index: 9999 !important;
      }
      #printable-trip-ticket,
      #printable-trip-ticket * {
        visibility: visible !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      img {
        max-width: 100% !important;
        height: auto !important;
        display: block !important;
        margin-top: 0 !important;
        margin-bottom: 6px !important;
        margin-left: auto !important;
        margin-right: auto !important;
        padding-top: 0 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    </style>
  </head>
  <body>
    ${ticketElem.outerHTML}
  </body>
</html>`)
    iframeDoc.close()

    let hasTriggered = false
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null

    const triggerPrint = () => {
      if (hasTriggered) {
        return
      }
      hasTriggered = true
      if (fallbackTimer) {
        clearTimeout(fallbackTimer)
        fallbackTimer = null
      }

      try {
        iframe.contentWindow?.focus()
        iframe.contentWindow?.print()
      } catch {
        window.print()
      } finally {
        setTimeout(() => {
          try {
            iframe.remove()
          } catch {
            // ignore
          }
        }, 1500)
      }
    }

    // Ensure all images are loaded inside the iframe before prompting print ONCE
    const images = iframeDoc.getElementsByTagName('img')
    if (images.length === 0 || images[0].complete) {
      setTimeout(triggerPrint, 150)
    } else {
      images[0].onload = () => setTimeout(triggerPrint, 100)
      images[0].onerror = () => setTimeout(triggerPrint, 100)
      fallbackTimer = setTimeout(triggerPrint, 600)
    }
  }

  const modalJSX = (
    <div
      id="trip-ticket-modal-portal"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 p-2 sm:p-4 backdrop-blur-xs flex justify-center items-start print:p-0 print:bg-white print:static print:block print:overflow-visible"
    >
      <div className="relative w-full max-w-4xl rounded-2xl bg-white shadow-2xl overflow-hidden my-3 sm:my-6 print:my-0 print:shadow-none print:max-w-none print:w-full print:rounded-none print:static print:block print:overflow-visible">
          {/* Modal Header Bar - Sticky so buttons are ALWAYS visible */}
          <div className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-5 sm:px-6 py-3.5 backdrop-blur-md shadow-xs print:hidden">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white shadow-2xs">
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 leading-tight">Official Driver&apos;s Trip Ticket</h3>
                <p className="text-xs text-slate-500">Form FM-HFMS-MP-002 Rev 04 &bull; Ready to print</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-md transition cursor-pointer"
                onClick={handlePrint}
                type="button"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
                <span>Print Trip Ticket</span>
              </button>
              <button
                className="rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer"
                onClick={onClose}
                type="button"
              >
                Close
              </button>
            </div>
          </div>

          {/* Printable Document Area */}
          <div
            className="p-6 sm:p-10 text-slate-900 bg-white flex flex-col justify-between min-h-[900px] print:min-h-[calc(100vh-6mm)] print:p-0 print:m-0 print:w-full"
            id="printable-trip-ticket"
            style={{
              fontFamily: '"Times New Roman", Times, serif, Arial, sans-serif',
              color: '#000000',
              lineHeight: 1.35,
            }}
          >
            <div id="printable-trip-ticket-content" className="flex-1">
              {/* Header Image (header.png) */}
              <div className="w-full mb-2 text-center pt-0 mt-0">
                <img
                  alt="Republic of the Philippines - Department of Health - Margosatubig Regional Hospital"
                  className="w-full h-auto max-h-36 object-contain mx-auto block mt-0 pt-0"
                onError={(e) => {
                  const target = e.currentTarget
                  if (!target.dataset.fallback) {
                    target.dataset.fallback = '1'
                    target.src = `${apiBasePrefix}/header.png`
                  } else if (target.dataset.fallback === '1') {
                    target.dataset.fallback = '2'
                    target.src = './header.png'
                  }
                }}
                src={headerImg}
              />
            </div>

            {/* Document Title */}
            <div className="text-center my-3">
              <h2 className="text-base sm:text-lg font-bold uppercase tracking-wide">
                DRIVER&apos;S TRIP TICKET
              </h2>
            </div>

            {/* Date Row (Right-aligned) */}
            <div className="flex justify-end mb-4 text-xs sm:text-sm">
              <div className="text-center min-w-[200px]">
                <div className="border-b border-black pb-0.5 font-semibold text-center">
                  {displayDate || <span className="inline-block w-28">&nbsp;</span>}
                </div>
                <div className="text-[11px] sm:text-xs mt-0.5">Date</div>
              </div>
            </div>

            {/* Main Form Fields */}
            <div className="space-y-2 text-xs sm:text-sm mb-5">
              <div className="flex items-end">
                <span className="w-60 shrink-0 font-medium">Series No.</span>
                <span className="mr-2 font-bold">:</span>
                <span className="border-b border-black font-semibold flex-1 pb-0.5">
                  {data.reservation_no}
                </span>
              </div>

              <div className="flex items-end">
                <span className="w-60 shrink-0 font-medium">Driver of Vehicle</span>
                <span className="mr-2 font-bold">:</span>
                <span className="border-b border-black font-semibold flex-1 pb-0.5">
                  {data.driver_name ?? <span className="inline-block w-32">&nbsp;</span>}
                </span>
              </div>

              <div className="flex items-end">
                <span className="w-60 shrink-0 font-medium">Official Vehicle Used/Plate No.</span>
                <span className="mr-2 font-bold">:</span>
                <span className="border-b border-black font-semibold flex-1 pb-0.5">
                  {data.vehicle_code ? `${data.vehicle_code} - ${data.vehicle_name}` : ''}
                </span>
              </div>

              <div className="flex items-end">
                <span className="w-60 shrink-0 font-medium">Authorized Passenger</span>
                <span className="mr-2 font-bold">:</span>
                <span className="border-b border-black flex-1 pb-0.5">
                  {authorizedPassengerSummary || <span className="inline-block w-32">&nbsp;</span>}
                </span>
              </div>

              <div className="flex items-end">
                <span className="w-60 shrink-0 font-medium">Destination</span>
                <span className="mr-2 font-bold">:</span>
                <span className="border-b border-black flex-1 pb-0.5">
                  {data.destination || <span className="inline-block w-32">&nbsp;</span>}
                </span>
              </div>

              <div className="flex items-end">
                <span className="w-60 shrink-0 font-medium">Purpose</span>
                <span className="mr-2 font-bold">:</span>
                <span className="border-b border-black flex-1 pb-0.5">
                  {data.purpose}
                </span>
              </div>
            </div>

            {/* Recommending Approval and Approved by */}
            <div className="grid grid-cols-2 gap-8 my-6 text-xs sm:text-sm">
              <div>
                <p className="font-medium mb-8">Recommending Approval:</p>
                <div className="border-b border-black w-11/12">&nbsp;</div>
              </div>
              <div>
                <p className="font-medium mb-8">Approved by:</p>
                <div className="border-b border-black w-11/12">&nbsp;</div>
              </div>
            </div>

            {/* 2-Column Section: Left (Timestamps & Speedometer) | Right (Gasoline Issued/Used) */}
            <div className="grid grid-cols-2 gap-x-6 sm:gap-x-8 gap-y-2 my-3 text-[11px] sm:text-xs">
              {/* Left Column: Timestamps & Speedometer */}
              <div className="space-y-3 flex flex-col justify-between">
                {/* Travel Execution Timestamps */}
                <div className="space-y-1.5">
                  <div className="flex items-end justify-between">
                    <span className="font-medium pr-1">Time of departure from MRH</span>
                    <div className="flex items-end gap-1 min-w-[110px]">
                      <span className="border-b border-black flex-1 text-center font-semibold pb-0.5">
                        {departureTimeDisplay || <span className="inline-block w-16">&nbsp;</span>}
                      </span>
                      <span className="text-[10px] font-medium">AM/PM</span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between">
                    <span className="font-medium pr-1">Time of arrival at destination</span>
                    <div className="flex items-end gap-1 min-w-[110px]">
                      <span className="border-b border-black flex-1 text-center pb-0.5">&nbsp;</span>
                      <span className="text-[10px] font-medium">AM/PM</span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between">
                    <span className="font-medium pr-1 leading-tight">Time of departure from above dest.</span>
                    <div className="flex items-end gap-1 min-w-[110px]">
                      <span className="border-b border-black flex-1 text-center pb-0.5">&nbsp;</span>
                      <span className="text-[10px] font-medium">AM/PM</span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between">
                    <span className="font-medium pr-1">Time of arrival at MRH</span>
                    <div className="flex items-end gap-1 min-w-[110px]">
                      <span className="border-b border-black flex-1 text-center font-semibold pb-0.5">
                        {checkInTimeDisplay || <span className="inline-block w-16">&nbsp;</span>}
                      </span>
                      <span className="text-[10px] font-medium">AM/PM</span>
                    </div>
                  </div>
                </div>

                {/* Speedometer Reading */}
                <div className="pt-2 border-t border-black/20">
                  <p className="font-bold mb-1 uppercase tracking-wide text-[10px] sm:text-[11px]">
                    SPEEDOMETER READING IF ANY
                  </p>
                  <div className="space-y-1">
                    <div className="flex items-end justify-between">
                      <span className="pr-1">At the beginning of the trip</span>
                      <div className="flex items-end gap-1 min-w-[110px]">
                        <span className="border-b border-black flex-1 text-center font-semibold pb-0.5">
                          {startOdometerDisplay || <span className="inline-block w-16">&nbsp;</span>}
                        </span>
                        <span className="text-[10px] font-medium">Km</span>
                      </div>
                    </div>

                    <div className="flex items-end justify-between">
                      <span className="pr-1">At the end of the trip</span>
                      <div className="flex items-end gap-1 min-w-[110px]">
                        <span className="border-b border-black flex-1 text-center font-semibold pb-0.5">
                          {endOdometerDisplay || <span className="inline-block w-16">&nbsp;</span>}
                        </span>
                        <span className="text-[10px] font-medium">Km</span>
                      </div>
                    </div>

                    <div className="flex items-end justify-between font-medium">
                      <span className="pr-1">Distance travelled</span>
                      <div className="flex items-end gap-1 min-w-[110px]">
                        <span className="border-b border-black flex-1 text-center font-semibold pb-0.5">
                          {distanceTravelledDisplay || <span className="inline-block w-16">&nbsp;</span>}
                        </span>
                        <span className="text-[10px] font-medium">Km</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Gasoline Issued / Purchased and Used */}
              <div className="border-l border-black/20 pl-4 sm:pl-6 space-y-1">
                <p className="font-bold mb-1 uppercase tracking-wide text-[10px] sm:text-[11px]">
                  GASOLINE ISSUED/PURCHASED AND USED
                </p>
                <div className="space-y-0.5">
                  <div className="flex items-end justify-between">
                    <span className="pr-1">Balance in tank before trip</span>
                    <div className="flex items-end gap-1 min-w-[90px]">
                      <span className="border-b border-black flex-1 text-center pb-0.5">&nbsp;</span>
                      <span className="text-[10px] font-medium">Liters</span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between">
                    <span className="pr-1">Issued by office from stock</span>
                    <div className="flex items-end gap-1 min-w-[90px]">
                      <span className="border-b border-black flex-1 text-center pb-0.5">&nbsp;</span>
                      <span className="text-[10px] font-medium">Liters</span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between">
                    <span className="pr-1">Additional purchase during trip</span>
                    <div className="flex items-end gap-1 min-w-[90px]">
                      <span className="border-b border-black flex-1 text-center pb-0.5">&nbsp;</span>
                      <span className="text-[10px] font-medium">Liters</span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between font-semibold">
                    <span className="pr-1">TOTAL</span>
                    <div className="flex items-end gap-1 min-w-[90px]">
                      <span className="border-b border-black flex-1 text-center pb-0.5">&nbsp;</span>
                      <span className="text-[10px] font-medium">Liters</span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between">
                    <span className="pr-1">Less: Fuel consumed during trip</span>
                    <div className="flex items-end gap-1 min-w-[90px]">
                      <span className="border-b border-black flex-1 text-center font-semibold pb-0.5">
                        {fuelConsumedDisplay || <span className="inline-block w-14">&nbsp;</span>}
                      </span>
                      <span className="text-[10px] font-medium">Liters</span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between font-semibold">
                    <span className="pr-1">Balance in tank at end of trip</span>
                    <div className="flex items-end gap-1 min-w-[90px]">
                      <span className="border-b border-black flex-1 text-center pb-0.5">&nbsp;</span>
                      <span className="text-[10px] font-medium">Liters</span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between pt-0.5">
                    <span className="pr-1 leading-tight">Approx. distance travelled to &amp; from</span>
                    <div className="flex items-end gap-1 min-w-[90px]">
                      <span className="border-b border-black flex-1 text-center pb-0.5">&nbsp;</span>
                      <span className="text-[10px] font-medium">Km/L</span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between">
                    <span className="pr-1">Gear oil used</span>
                    <div className="flex items-end gap-1 min-w-[90px]">
                      <span className="border-b border-black flex-1 text-center pb-0.5">&nbsp;</span>
                      <span className="text-[10px] font-medium">Liters</span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between">
                    <span className="pr-1">Lubricating oil used</span>
                    <div className="flex items-end gap-1 min-w-[90px]">
                      <span className="border-b border-black flex-1 text-center pb-0.5">&nbsp;</span>
                      <span className="text-[10px] font-medium">Liters</span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between">
                    <span className="pr-1">Grease issued</span>
                    <div className="flex items-end gap-1 min-w-[90px]">
                      <span className="border-b border-black flex-1 text-center pb-0.5">&nbsp;</span>
                      <span className="text-[10px] font-medium">Liters</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Remarks */}
            <div className="my-2.5 text-xs sm:text-sm">
              <div className="flex items-end">
                <span className="font-bold mr-2 text-[11px] sm:text-xs">REMARKS</span>
                <span className="border-b border-black flex-1 pb-0.5 text-xs">
                  {data.remarks || <span className="inline-block w-16">&nbsp;</span>}
                </span>
              </div>
              <div className="border-b border-black h-2.5">&nbsp;</div>
            </div>

            {/* Driver Certification */}
            <div className="my-3 text-xs sm:text-sm">
              <p className="font-semibold mb-3 text-[11px] sm:text-xs">
                I hereby certify to the correctness of the above statement.
              </p>
              <div className="flex justify-end">
                <div className="text-center min-w-[240px]">
                  <div className="border-b border-black pb-0.5 font-bold uppercase text-xs sm:text-sm">
                    {data.driver_name || <span className="inline-block w-40">&nbsp;</span>}
                  </div>
                  <p className="text-[10px] sm:text-[11px] mt-0.5">Signature over Printed Name</p>
                  <p className="text-xs sm:text-sm font-semibold">Driver</p>
                </div>
              </div>
            </div>

            {/* Passengers Certification & Signature Slots */}
            <div className="my-3 text-xs sm:text-sm">
              <p className="font-semibold mb-3 text-[11px] sm:text-xs">
                I/We hereby certify that I/we have used this vehicle on official business as stated above.
              </p>

              {/* Grid of passenger signature slots (3 columns) */}
              <div className="grid grid-cols-3 gap-x-6 gap-y-3 text-center">
                {passengerSlots.map((passengerName, idx) => (
                  <div className="space-y-0.5" key={idx}>
                    <div className="border-b border-black pb-0.5 font-semibold text-xs min-h-[18px] truncate">
                      {passengerName ? passengerName.toUpperCase() : <span className="inline-block w-24">&nbsp;</span>}
                    </div>
                    <p className="text-[10px] leading-tight">Signature over Printed Name</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Official Footer Control Block - Pinned to bottom with mt-auto */}
          <div
            id="printable-trip-ticket-footer"
            className="mt-auto pt-2 border-t border-black text-[10px] sm:text-[11px] font-mono font-semibold flex items-center justify-between tracking-wider"
          >
            <span>FM-HFMS-MP-002</span>
            <span>REVISION: 04</span>
            <span>EFFECTIVITY DATE: June 01, 2026</span>
          </div>
        </div>

        {/* Modal Bottom Action Bar (Hidden on Print) */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 sm:px-6 py-4 print:hidden">
          <p className="text-xs text-slate-500">Official Hospital Driver&apos;s Trip Ticket</p>
          <div className="flex items-center gap-2.5">
            <button
              className="rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer"
              onClick={onClose}
              type="button"
            >
              Close
            </button>
            <button
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2 text-xs sm:text-sm font-semibold text-white shadow-md transition cursor-pointer"
              onClick={handlePrint}
              type="button"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              <span>Print Trip Ticket</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modalJSX, document.body) : modalJSX
}

export default TripTicketModal
