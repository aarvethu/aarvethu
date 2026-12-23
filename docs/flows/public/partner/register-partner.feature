@flow:PUB-PARTNER-REGISTER @role:public @ui-verified
Feature: Submit a partner application
  As a partner organisation I want to register my interest or institution so that I can join AARVETHU.

  Background:
    Given I am signed out and I open the "Partner with us" page

  Scenario: Visitor chooses a partner path
    Then I see "Partner with AARVETHU." and the choices "College Partner", "Student Guide", "Learning Partner" and "Career Partner"
    When I choose "College Partner"
    Then I see the institution form with the sections "Institution details", "Official representative", "Location" and "Set your College Portal login"
    And I see the button "Register institution"

  Scenario: College partner submits the institution form
    When I fill the institution type, ownership, institution name, official email, representative details, state and city, portal login email and agree to the terms
    And I verify each email with its code
    And I choose "Register institution"
    Then I see "Registering…" while it saves
    And I see "Institution registered — sign in with the one-time code we email you, then complete your profile to submit for verification."
    And the login page opens for the college tab

  Scenario: Institution form is incomplete
    When I leave the institution type empty and submit
    Then I see "Select an institution type."
    And when I leave the institution name empty I see "Institution name is required."
    And when I enter a personal email I see that an official institutional email is required
    And when I do not verify the official email I see "Please verify the official email."

  Scenario: Guide registers an account
    When I choose "Student Guide"
    Then I see the guide registration form
    And the note "Creating a guide account is free. Your profile and listing are reviewed separately."
    And I see "Verify your email and create your guide account right here — no separate page."

  Scenario: Learning or career partner submits an interest form
    When I choose "Learning Partner" or "Career Partner"
    Then I see "Register your interest" with "Share a few details and our team will get in touch. No account is created yet."
    When I submit with my name, verified organisation email and organisation name
    Then I see "Thank you" and "We've received your interest. Our partnerships team will reach out to you at" my email

  Scenario: Interest form has an error
    When I submit without a name
    Then I see "Please enter your name."
    And when the email is not verified I see "Please verify your email before sending."
    And when the organisation name is empty I see "Please enter your organisation name."
