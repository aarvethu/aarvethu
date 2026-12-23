@flow:AUTH-STAFF-SUPERADMIN @role:public @ui-verified
Feature: Sign in to the Super Admin area
  As a Super Admin I want a separate staff sign-in so that I can reach the administration console without a password.

  Background:
    Given I am signed out and I open the "Super Admin" staff sign-in page

  Scenario: Staff member signs in with an email code
    Then I see "Super Admin" and "Sign in to the administration console."
    When I enter my staff email in "Email" and choose "Continue"
    Then I see "Verification code" and "Enter the code we emailed you."
    When I enter the code and choose "Verify & Continue"
    Then I arrive at the admin dashboard
    And I see "Restricted staff area." at the bottom of the form

  Scenario: Email is not valid or the code is empty
    When I choose "Continue" with an invalid email
    Then I see "Please enter a valid email"
    And when I choose "Verify & Continue" without a code I see "Enter the code sent to your email."

  Scenario: Email belongs to another role
    When I sign in with an email registered as a student, guide, college or support user
    Then I see "This email is registered as" that role
    And I am not signed in to the Admin console

  Scenario: Code needs to be resent
    When I choose "Resend code" after the wait
    Then a new code is sent and the button shows "Resend code in" and the seconds while it waits
