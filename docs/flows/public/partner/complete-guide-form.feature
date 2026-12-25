@flow:PUB-APPLY-GUIDE @role:public @missing-ui
Feature: Complete the Student Guide form
  As an applicant I want to complete the Student Guide form with a clear outcome.

  Background:
    Given I am on the public site and I open Partner With Us → Student Guide

  Scenario: Track fields
    When I select Student Guide
    Then I see these instructions: Choose Individual or Consultancy. Individual permits personal email and sets Independent Guide. Consultancy requires legal name, work email and Owner, Partner, Authorised representative or Other.

  Scenario: Dependent questions
    When I choose the applicable options
    Then the form applies these rules: Select languages and state-district pairs. Allow Tamil, English, Hindi, Telugu, Malayalam, Kannada and Other. Experience is optional in whole years, including zero.

  Scenario: Missing answers
    When I enter fractional or negative experience or omit a language or district
    Then I must correct the relevant field before review

  Scenario: Declaration
    When I reach the final review
    Then I must accept this statement: I am an adult authorised to apply. I will use permitted student details only for requested admission assistance. I will not resell them, charge unauthorised fees or guarantee admission.

  Scenario: Consent refused
    When I leave the required declaration unticked
    Then I cannot submit and no access is granted
