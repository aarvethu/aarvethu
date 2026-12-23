@flow:AUTH-STAFF-SUPPORT @role:public @ui-verified
Feature: Sign in to the Support console
  As a Support staff member I want a separate sign-in so that I can reach the support console with an emailed code.

  Background:
    Given I am signed out and I open the "Support" staff sign-in page

  Scenario: Support staff signs in with an email code
    Then I see "Support" and "Sign in to the support console."
    When I enter my staff email in "Email" and choose "Continue"
    Then I see "Verification code" and "Enter the code we emailed you."
    When I enter the code and choose "Verify & Continue"
    Then I arrive at the support console
    And I see "Restricted staff area." at the bottom of the form

  Scenario: Email is not valid or the code is empty
    When I choose "Continue" with an invalid email
    Then I see "Please enter a valid email"
    And when I choose "Verify & Continue" without a code I see "Enter the code sent to your email."

  Scenario: Email belongs to another role
    When I sign in with an email registered as a student, guide, college or admin user
    Then I see "This email is registered as" that role
    And I am not signed in to the Support console
