import {
  ArrowCounterClockwiseIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowSquareOutIcon,
  ArrowsLeftRightIcon,
  ArrowsOutIcon,
  BuildingOfficeIcon,
  CalendarDotsIcon,
  CalendarPlusIcon as PhosphorCalendarPlusIcon,
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CaretUpDownIcon,
  ChatCircleIcon,
  CheckIcon as PhosphorCheckIcon,
  ClipboardTextIcon,
  ClockIcon as PhosphorClockIcon,
  ColumnsIcon,
  CopyIcon,
  CurrencyDollarIcon,
  DotsThreeIcon,
  DownloadIcon as PhosphorDownloadIcon,
  EnvelopeIcon,
  FileTextIcon,
  FunnelIcon,
  GearIcon,
  InfoIcon as PhosphorInfoIcon,
  ListIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  MegaphoneIcon,
  MinusIcon as PhosphorMinusIcon,
  MonitorIcon,
  MoonIcon,
  PackageIcon,
  PaperPlaneTiltIcon,
  PencilSimpleIcon,
  PhoneIcon as PhosphorPhoneIcon,
  PlusIcon as PhosphorPlusIcon,
  PushPinIcon as PhosphorPushPinIcon,
  SquaresFourIcon,
  StorefrontIcon,
  SunIcon,
  TrashIcon,
  UploadIcon as PhosphorUploadIcon,
  UsersIcon,
  VideoCameraIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { Icon, IconProps } from "@phosphor-icons/react";
import { forwardRef } from "react";

/*
  The app's icon set. Size comes from the --icon token, so every shared icon matches.
  Icons are decorative; put the accessible name on the control.
*/
function sharedIcon(IconComponent: Icon, displayName: string): Icon {
  const SharedIcon = forwardRef<SVGSVGElement, IconProps>(({ className, ...props }, ref) => (
    <IconComponent
      ref={ref}
      className={className ? `app-icon lucide ${className}` : "app-icon lucide"}
      {...props}
    />
  ));
  SharedIcon.displayName = displayName;
  return SharedIcon;
}

export const BackIcon = sharedIcon(ArrowLeftIcon, "BackIcon");
export const ForwardIcon = sharedIcon(ArrowRightIcon, "ForwardIcon");
export const ClientIcon = sharedIcon(BuildingOfficeIcon, "ClientIcon");
export const CalendarIcon = sharedIcon(CalendarDotsIcon, "CalendarIcon");
export const CalendarPlusIcon = sharedIcon(PhosphorCalendarPlusIcon, "CalendarPlusIcon");
export const CheckIcon = sharedIcon(PhosphorCheckIcon, "CheckIcon");
export const ChevronDownIcon = sharedIcon(CaretDownIcon, "ChevronDownIcon");
export const ChevronLeftIcon = sharedIcon(CaretLeftIcon, "ChevronLeftIcon");
export const ChevronRightIcon = sharedIcon(CaretRightIcon, "ChevronRightIcon");
export const SelectIcon = sharedIcon(CaretUpDownIcon, "SelectIcon");
export const AlertIcon = sharedIcon(WarningCircleIcon, "AlertIcon");
export const CloseOutIcon = sharedIcon(ClipboardTextIcon, "CloseOutIcon");
export const ClockIcon = sharedIcon(PhosphorClockIcon, "ClockIcon");
export const CompareIcon = sharedIcon(ColumnsIcon, "CompareIcon");
export const DuplicateIcon = sharedIcon(CopyIcon, "DuplicateIcon");
export const MoneyIcon = sharedIcon(CurrencyDollarIcon, "MoneyIcon");
export const DownloadIcon = sharedIcon(PhosphorDownloadIcon, "DownloadIcon");
export const MoreIcon = sharedIcon(DotsThreeIcon, "MoreIcon");
export const ExternalLinkIcon = sharedIcon(ArrowSquareOutIcon, "ExternalLinkIcon");
export const ReportIcon = sharedIcon(FileTextIcon, "ReportIcon");
export const OverviewIcon = sharedIcon(SquaresFourIcon, "OverviewIcon");
export const FilterIcon = sharedIcon(FunnelIcon, "FilterIcon");
export const InfoIcon = sharedIcon(PhosphorInfoIcon, "InfoIcon");
export const MailIcon = sharedIcon(EnvelopeIcon, "MailIcon");
export const PinIcon = sharedIcon(MapPinIcon, "PinIcon");
export const SwapIcon = sharedIcon(ArrowsLeftRightIcon, "SwapIcon");
export const ExpandIcon = sharedIcon(ArrowsOutIcon, "ExpandIcon");
export const MenuIcon = sharedIcon(ListIcon, "MenuIcon");
export const CampaignIcon = sharedIcon(MegaphoneIcon, "CampaignIcon");
export const AskIcon = sharedIcon(ChatCircleIcon, "AskIcon");
export const MinusIcon = sharedIcon(PhosphorMinusIcon, "MinusIcon");
export const SystemIcon = sharedIcon(MonitorIcon, "SystemIcon");
export const DarkIcon = sharedIcon(MoonIcon, "DarkIcon");
export const InventoryIcon = sharedIcon(PackageIcon, "InventoryIcon");
export const EditIcon = sharedIcon(PencilSimpleIcon, "EditIcon");
export const PhoneIcon = sharedIcon(PhosphorPhoneIcon, "PhoneIcon");
export const PlusIcon = sharedIcon(PhosphorPlusIcon, "PlusIcon");
export const BaselinePinIcon = sharedIcon(PhosphorPushPinIcon, "BaselinePinIcon");
export const ResetIcon = sharedIcon(ArrowCounterClockwiseIcon, "ResetIcon");
export const SearchIcon = sharedIcon(MagnifyingGlassIcon, "SearchIcon");
export const SendIcon = sharedIcon(PaperPlaneTiltIcon, "SendIcon");
export const SettingsIcon = sharedIcon(GearIcon, "SettingsIcon");
export const StoreIcon = sharedIcon(StorefrontIcon, "StoreIcon");
export const LightIcon = sharedIcon(SunIcon, "LightIcon");
export const RemoveIcon = sharedIcon(TrashIcon, "RemoveIcon");
export const UploadIcon = sharedIcon(PhosphorUploadIcon, "UploadIcon");
export const StaffIcon = sharedIcon(UsersIcon, "StaffIcon");
export const VideoIcon = sharedIcon(VideoCameraIcon, "VideoIcon");
export const CloseIcon = sharedIcon(XIcon, "CloseIcon");
